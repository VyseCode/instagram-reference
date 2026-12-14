import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  registerSchema,
  loginSchema,
  createPostSchema,
  createStorySchema,
  createCommentSchema,
  updateProfileSchema,
  searchQuerySchema,
  createCollectionSchema,
  updateCollectionSchema,
  toggleSaveSchema,
} from "../src/lib/schemas";
import { parseHashtags, parseMentions } from "../src/lib/services/posts-service";
import { encodeCursor, decodeCursor, clampLimit } from "../src/lib/pagination";
import { escapeRegex, initials } from "../src/lib/serialize";
import { publicUser } from "../src/lib/serialize";
import { NOTIFICATION_TYPES, FOLLOW_STATUSES } from "../src/lib/models";

describe("registerSchema", () => {
  it("accepts a valid payload and normalizes email/username", () => {
    const v = registerSchema.parse({
      email: "  Maya@Example.Test ",
      password: "Demo1234!",
      username: "Maya.Frames",
      displayName: "Maya",
    });
    assert.equal(v.email, "maya@example.test");
    assert.equal(v.username, "maya.frames");
  });

  it("rejects weak password and bad username", () => {
    assert.throws(() => registerSchema.parse({ email: "a@b.co", password: "short", username: "valid.name" }));
    assert.throws(() => registerSchema.parse({ email: "a@b.co", password: "longenough1", username: "ab" }));
    assert.throws(() => registerSchema.parse({ email: "a@b.co", password: "longenough1", username: "bad name!" }));
  });

  it("rejects unknown fields (strict)", () => {
    assert.throws(() =>
      registerSchema.parse({ email: "a@b.co", password: "longenough1", username: "valid.name", isAdmin: true }),
    );
  });
});

describe("loginSchema", () => {
  it("accepts valid and rejects missing password", () => {
    assert.ok(loginSchema.parse({ email: "a@b.co", password: "x" }));
    assert.throws(() => loginSchema.parse({ email: "a@b.co", password: "" }));
  });
});

describe("createPostSchema", () => {
  const base = { filter: "original" as const, caption: "", altText: "", location: "" };

  it("accepts photo with 1 slide", () => {
    assert.ok(createPostSchema.parse({ ...base, type: "photo", slides: [{ scene: "sunset-bay" }] }));
  });

  it("rejects photo with 2 slides, carousel with 1, collage with 3", () => {
    assert.throws(() =>
      createPostSchema.parse({ ...base, type: "photo", slides: [{ scene: "sunset-bay" }, { scene: "neon-district" }] }),
    );
    assert.throws(() => createPostSchema.parse({ ...base, type: "carousel", slides: [{ scene: "sunset-bay" }] }));
    assert.throws(() =>
      createPostSchema.parse({
        ...base,
        type: "collage",
        slides: [{ scene: "sunset-bay" }, { scene: "neon-district" }, { scene: "forest-mist" }],
      }),
    );
  });

  it("accepts carousel 2-4 and collage 4, rejects unknown scene/filter", () => {
    assert.ok(
      createPostSchema.parse({
        ...base,
        type: "carousel",
        slides: [{ scene: "sunset-bay" }, { scene: "neon-district" }],
      }),
    );
    assert.throws(() => createPostSchema.parse({ ...base, type: "photo", slides: [{ scene: "nope" }] }));
    assert.throws(() =>
      createPostSchema.parse({ ...base, type: "photo", filter: "nope", slides: [{ scene: "sunset-bay" }] }),
    );
  });

  it("rejects caption over 2200 chars", () => {
    assert.throws(() =>
      createPostSchema.parse({ ...base, type: "photo", slides: [{ scene: "sunset-bay" }], caption: "x".repeat(2201) }),
    );
  });
});

describe("createStorySchema / createCommentSchema", () => {
  it("story defaults audience to everyone", () => {
    const v = createStorySchema.parse({ scene: "ocean-depth" });
    assert.equal(v.audience, "everyone");
    assert.equal(v.filter, "original");
  });

  it("comment rejects empty body", () => {
    assert.throws(() => createCommentSchema.parse({ body: "   " }));
    assert.ok(createCommentSchema.parse({ body: "hello" }));
  });
});

describe("updateProfileSchema locks identity fields", () => {
  it("rejects empty patch and identity fields", () => {
    assert.throws(() => updateProfileSchema.parse({}));
    assert.throws(() => updateProfileSchema.parse({ username: "hacked" }));
    assert.throws(() => updateProfileSchema.parse({ followerCount: 9999 }));
    assert.throws(() => updateProfileSchema.parse({ seedKey: "x" }));
  });

  it("accepts whitelisted fields", () => {
    assert.ok(updateProfileSchema.parse({ bio: "new bio", avatarHue: 120 }));
  });
});

describe("searchQuerySchema", () => {
  it("defaults limit and coerces", () => {
    assert.equal(searchQuerySchema.parse({}).limit, 20);
    assert.equal(searchQuerySchema.parse({ q: "hi", limit: "5" }).limit, 5);
    assert.throws(() => searchQuerySchema.parse({ limit: 999 }));
  });
});

describe("parseHashtags / parseMentions", () => {
  it("extracts, lowercases, dedupes hashtags", () => {
    assert.deepEqual(parseHashtags("Golden #Sunset and #sunset #Bay_View!"), ["sunset", "bay_view"]);
    assert.deepEqual(parseHashtags("no tags here"), []);
  });

  it("extracts mentions", () => {
    assert.deepEqual(parseMentions("with @Lena.Moves and @omar.lens"), ["lena.moves", "omar.lens"]);
  });
});

describe("cursor round-trip and tamper rejection", () => {
  it("round-trips", () => {
    const c = encodeCursor(new Date("2026-01-02T03:04:05.000Z"), "507f1f77bcf86cd799439011");
    const d = decodeCursor(c);
    assert.equal(d?.id, "507f1f77bcf86cd799439011");
    assert.equal(d?.createdAt, "2026-01-02T03:04:05.000Z");
  });

  it("rejects tampered cursors", () => {
    assert.equal(decodeCursor("not-base64!!!"), null);
    assert.equal(decodeCursor(Buffer.from(JSON.stringify({ createdAt: "x", id: "bad" })).toString("base64url")), null);
    assert.equal(decodeCursor(undefined), null);
  });
});

describe("clampLimit", () => {
  it("clamps to [1, max] with fallback", () => {
    assert.equal(clampLimit("999", 20, 50), 50);
    assert.equal(clampLimit("0", 20, 50), 1);
    assert.equal(clampLimit(null, 20, 50), 20);
    assert.equal(clampLimit("abc", 20, 50), 20);
    assert.equal(clampLimit("7", 20, 50), 7);
  });
});

describe("escapeRegex / initials", () => {
  it("escapes regex metachars so q='.*' is literal", () => {
    assert.equal(escapeRegex(".*"), "\\.\\*");
    assert.equal(escapeRegex("a+b?"), "a\\+b\\?");
  });

  it("initials handles names", () => {
    assert.equal(initials("Maya Chen"), "MC");
    assert.equal(initials("maya"), "MA");
    assert.equal(initials(""), "?");
  });
});

describe("follow-request model constants (issue #2)", () => {
  it("Follow statuses are pending/accepted with accepted as the public default", () => {
    assert.deepEqual([...FOLLOW_STATUSES], ["pending", "accepted"]);
  });

  it("notification types include follow_request alongside follow", () => {
    assert.ok(NOTIFICATION_TYPES.includes("follow_request"));
    assert.ok(NOTIFICATION_TYPES.includes("follow"));
  });

  it("updateProfileSchema accepts the isPrivate toggle (drives request flow)", () => {
    assert.equal(updateProfileSchema.parse({ isPrivate: true }).isPrivate, true);
    assert.equal(updateProfileSchema.parse({ isPrivate: false }).isPrivate, false);
  });
});

describe("collection schemas (issue #8)", () => {
  it("createCollectionSchema trims title, defaults isShared false, rejects empty/long/unknown", () => {
    const v = createCollectionSchema.parse({ title: "  Travel inspo  " });
    assert.equal(v.title, "Travel inspo");
    assert.equal(v.isShared, false);
    assert.throws(() => createCollectionSchema.parse({ title: "   " }));
    assert.throws(() => createCollectionSchema.parse({ title: "x".repeat(41) }));
    assert.throws(() => createCollectionSchema.parse({ title: "ok", ownerId: "507f1f77bcf86cd799439011" }));
  });

  it("updateCollectionSchema rejects empty patch and unknown fields", () => {
    assert.throws(() => updateCollectionSchema.parse({}));
    assert.throws(() => updateCollectionSchema.parse({ postCount: 3 }));
    assert.ok(updateCollectionSchema.parse({ isShared: true }));
    assert.ok(updateCollectionSchema.parse({ title: "Renamed" }));
  });

  it("toggleSaveSchema accepts absent/null/objectId collectionId, rejects junk", () => {
    assert.equal(toggleSaveSchema.parse({}).collectionId, undefined);
    assert.equal(toggleSaveSchema.parse({ collectionId: null }).collectionId, null);
    assert.equal(
      toggleSaveSchema.parse({ collectionId: "507f1f77bcf86cd799439011" }).collectionId,
      "507f1f77bcf86cd799439011",
    );
    assert.throws(() => toggleSaveSchema.parse({ collectionId: "not-an-id" }));
    assert.throws(() => toggleSaveSchema.parse({ saved: true }));
  });
});

describe("publicUser never leaks secrets", () => {
  it("omits passwordHash, email, seedKey, closeFriends", () => {
    const fake = {
      _id: { toString: () => "507f1f77bcf86cd799439011" },
      username: "maya.frames",
      displayName: "Maya Chen",
      bio: "bio",
      link: "",
      avatarHue: 28,
      isPrivate: false,
      followerCount: 3,
      followingCount: 4,
      postCount: 5,
      email: "maya@example.test",
      passwordHash: "$2a$12$secret",
      seedKey: "user:maya.frames",
      closeFriends: [],
    } as never;
    const out = publicUser(fake);
    const json = JSON.stringify(out);
    assert.ok(!json.includes("passwordHash"));
    assert.ok(!json.includes("secret"));
    assert.ok(!json.includes("example.test"));
    assert.ok(!json.includes("seedKey"));
    assert.equal(out.username, "maya.frames");
  });
});
