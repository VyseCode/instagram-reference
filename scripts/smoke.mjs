#!/usr/bin/env node
/**
 * HTTP smoke matrix for Prism (instagram-reference).
 * Usage: BASE_URL=http://127.0.0.1:4005 npm run smoke
 * Exits non-zero on first failed assertion.
 */
const BASE = process.env.BASE_URL || "http://127.0.0.1:4005";

let passed = 0;
function ok(label) {
  passed += 1;
  console.log(`  ok ${passed}. ${label}`);
}
function fail(label, detail) {
  console.error(`FAIL: ${label} — ${detail}`);
  process.exit(1);
}
function assert(cond, label, detail = "") {
  if (!cond) fail(label, detail);
  ok(label);
}

class Jar {
  constructor() {
    this.cookies = new Map();
  }
  absorb(res) {
    const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of set) {
      const [pair] = c.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    // deletion cookies (empty value) — drop them
    for (const [k, v] of [...this.cookies]) if (v === "") this.cookies.delete(k);
  }
  header() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function req(jar, method, path, body) {
  const headers = { "content-type": "application/json" };
  if (jar && jar.header()) headers.cookie = jar.header();
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  if (jar) jar.absorb(res);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

function assertNoLeak(label, text) {
  for (const needle of ["passwordHash", "JWT_SECRET", "MONGODB_URI", "seedKey"]) {
    if (text.includes(needle)) fail(label, `response leaked ${needle}: ${text.slice(0, 300)}`);
  }
}

async function main() {
  console.log(`Smoke against ${BASE}`);

  // Health
  {
    const r = await req(null, "GET", "/api/health");
    assert(r.status === 200 && r.json?.ok === true, "GET /api/health 200", `${r.status} ${r.text.slice(0, 200)}`);
  }

  // Unauthenticated private read -> 401 with envelope
  {
    const r = await req(null, "GET", "/api/feed");
    assert(r.status === 401 && r.json?.ok === false && r.json?.error?.code, "GET /api/feed unauthenticated 401 envelope", `${r.status}`);
  }

  // /me logged out -> 200 {user:null}
  {
    const r = await req(null, "GET", "/api/auth/me");
    assert(r.status === 200 && r.json?.data?.user === null, "GET /api/auth/me logged-out 200 user:null", `${r.status} ${r.text.slice(0, 200)}`);
  }

  // Register fresh user
  const jar = new Jar();
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
  const fresh = {
    email: `smoke.${suffix}@example.test`,
    password: "SmokePass123!",
    username: `smoke.${suffix}`.slice(0, 30),
    displayName: "Smoke Tester",
  };
  {
    const r = await req(jar, "POST", "/api/auth/register", fresh);
    assert(r.status === 201 && r.json?.data?.user?.username === fresh.username, "POST /api/auth/register 201", `${r.status} ${r.text.slice(0, 300)}`);
    assertNoLeak("register no leak", r.text);
    const cookie = jar.header();
    assert(cookie.includes("prism_session="), "register sets session cookie");
  }
  // Duplicate register -> 409
  {
    const r = await req(new Jar(), "POST", "/api/auth/register", fresh);
    assert(r.status === 409, "duplicate register 409", `${r.status}`);
  }
  // Weak password -> 400
  {
    const r = await req(new Jar(), "POST", "/api/auth/register", { email: "weak@example.test", password: "short", username: "weakuser1" });
    assert(r.status === 400, "weak password 400", `${r.status}`);
  }
  // Wrong password login -> 401
  {
    const r = await req(new Jar(), "POST", "/api/auth/login", { email: fresh.email, password: "WrongPass123!" });
    assert(r.status === 401, "wrong password 401", `${r.status}`);
  }
  // Tampered cookie -> 401 on private read
  {
    const bad = new Jar();
    bad.cookies.set("prism_session", "tampered.token.value");
    const r = await req(bad, "GET", "/api/feed");
    assert(r.status === 401, "tampered cookie 401", `${r.status}`);
  }

  // Demo login (seeded)
  const demoJar = new Jar();
  {
    const r = await req(demoJar, "POST", "/api/auth/login", { email: "maya.frames@example.test", password: "Demo1234!" });
    assert(r.status === 200 && r.json?.data?.user?.username === "maya.frames", "demo login 200", `${r.status} ${r.text.slice(0, 300)}`);
    assertNoLeak("login no leak", r.text);
  }

  // Feed + pagination walk (no dup ids)
  let firstPostId = null;
  {
    const r = await req(demoJar, "GET", "/api/feed?limit=5");
    assert(r.status === 200 && Array.isArray(r.json?.data?.posts), "GET /api/feed 200 posts[]", `${r.status}`);
    const posts = r.json.data.posts;
    assert(posts.length > 0, "feed non-empty after seed", `len=${posts.length}`);
    firstPostId = posts[0].id;
    void posts[0].author.username;
    const seen = new Set(posts.map((p) => p.id));
    let cursor = r.json.data.nextCursor;
    let guard = 0;
    while (cursor && guard < 10) {
      guard += 1;
      const page = await req(demoJar, "GET", `/api/feed?limit=5&cursor=${encodeURIComponent(cursor)}`);
      assert(page.status === 200, `feed page ${guard} 200`, `${page.status}`);
      for (const p of page.json.data.posts) {
        if (seen.has(p.id)) fail("feed pagination no duplicates", `dup ${p.id}`);
        seen.add(p.id);
      }
      cursor = page.json.data.nextCursor;
    }
    ok(`feed cursor walk (${seen.size} unique posts, no dups)`);
    // limit clamp: limit=999 must not error and must return <=50
    const clamped = await req(demoJar, "GET", "/api/feed?limit=999");
    assert(clamped.status === 200 && clamped.json.data.posts.length <= 50, "feed limit clamped <=50", `${clamped.status} len=${clamped.json?.data?.posts?.length}`);
  }

  // Create post (carousel) as fresh user, then like/comment/save/share as demo
  let createdPostId = null;
  {
    const r = await req(jar, "POST", "/api/posts", {
      type: "carousel",
      slides: [{ scene: "sunset-bay" }, { scene: "neon-district" }],
      filter: "vivid",
      caption: `Smoke carousel post #smoketest @maya.frames`,
      altText: "Two simulated gradient scenes",
      location: "Smoke City",
    });
    assert(r.status === 201 && r.json?.data?.post?.id, "POST /api/posts carousel 201", `${r.status} ${r.text.slice(0, 300)}`);
    createdPostId = r.json.data.post.id;
    assert(r.json.data.post.hashtags.includes("smoketest"), "hashtag parsed on create");
    assert(r.json.data.post.mentions.includes("maya.frames"), "mention parsed on create");
  }
  // Invalid post (photo with 2 slides) -> 400
  {
    const r = await req(jar, "POST", "/api/posts", { type: "photo", slides: [{ scene: "sunset-bay" }, { scene: "neon-district" }] });
    assert(r.status === 400, "photo with 2 slides 400", `${r.status}`);
  }
  // Like toggle on created post (as demo)
  {
    const r1 = await req(demoJar, "POST", `/api/posts/${createdPostId}/like`);
    assert(r1.status === 200 && r1.json?.data?.liked === true, "like created post", `${r1.status} ${r1.text.slice(0, 200)}`);
    const r2 = await req(demoJar, "POST", `/api/posts/${createdPostId}/like`);
    assert(r2.status === 200 && r2.json?.data?.liked === false, "unlike toggles back", `${r2.status}`);
    const r3 = await req(demoJar, "POST", `/api/posts/${createdPostId}/like`);
    assert(r3.status === 200 && r3.json?.data?.liked === true, "re-like", `${r3.status}`);
  }
  // Comment + reply
  let commentId = null;
  {
    const r = await req(demoJar, "POST", `/api/posts/${createdPostId}/comment`, { body: "Smoke comment from demo" });
    assert(r.status === 201 && r.json?.data?.comment?.id, "POST comment 201", `${r.status} ${r.text.slice(0, 300)}`);
    commentId = r.json.data.comment.id;
    const reply = await req(jar, "POST", `/api/posts/${createdPostId}/comment`, { body: "Smoke reply", parentId: commentId });
    assert(reply.status === 201, "POST reply 201", `${reply.status} ${reply.text.slice(0, 200)}`);
    const list = await req(demoJar, "GET", `/api/posts/${createdPostId}/comments?limit=10`);
    assert(list.status === 200 && list.json.data.comments.length >= 1, "GET comments", `${list.status}`);
    assert(list.json.data.comments[0].replies.length >= 1, "reply nested under top-level");
    const empty = await req(demoJar, "POST", `/api/posts/${createdPostId}/comment`, { body: "   " });
    assert(empty.status === 400, "empty comment 400", `${empty.status}`);
  }
  // Save + share
  {
    const s = await req(demoJar, "POST", `/api/posts/${createdPostId}/save`);
    assert(s.status === 200 && s.json?.data?.saved === true, "save post", `${s.status}`);
    const sh = await req(demoJar, "POST", `/api/posts/${createdPostId}/share`);
    assert(sh.status === 200 && typeof sh.json?.data?.shareCount === "number", "share increments", `${sh.status}`);
    const savedTab = await req(demoJar, "GET", `/api/users/maya.frames/posts?tab=saved&limit=50`);
    assert(savedTab.status === 200 && savedTab.json.data.posts.some((p) => p.id === createdPostId), "saved tab contains post", `${savedTab.status}`);
    const likedTab = await req(demoJar, "GET", `/api/users/maya.frames/posts?tab=liked&limit=50`);
    assert(likedTab.status === 200 && likedTab.json.data.posts.some((p) => p.id === createdPostId), "liked tab contains post", `${likedTab.status}`);
  }
  // Post detail + delete ownership hiding (demo cannot delete fresh user's post -> 404)
  {
    const d = await req(demoJar, "GET", `/api/posts/${createdPostId}`);
    assert(d.status === 200 && d.json?.data?.post?.id === createdPostId, "GET post detail", `${d.status}`);
    const del = await req(demoJar, "DELETE", `/api/posts/${createdPostId}`);
    assert(del.status === 404, "non-owner delete hidden 404", `${del.status}`);
    const missing = await req(demoJar, "GET", "/api/posts/507f1f77bcf86cd799439011");
    assert(missing.status === 404, "missing post 404", `${missing.status}`);
  }

  // Stories: list, create, seen, reply
  let storyId = null;
  {
    const list = await req(demoJar, "GET", "/api/stories");
    assert(list.status === 200 && Array.isArray(list.json?.data?.groups), "GET /api/stories groups", `${list.status}`);
    const created = await req(jar, "POST", "/api/stories", { scene: "ocean-depth", filter: "cool", caption: "smoke story", audience: "everyone" });
    assert(created.status === 201 && created.json?.data?.story?.id, "POST story 201", `${created.status} ${created.text.slice(0, 300)}`);
    storyId = created.json.data.story.id;
    const seen = await req(demoJar, "POST", `/api/stories/${storyId}/seen`);
    assert(seen.status === 200 && seen.json?.data?.seen === true, "mark story seen", `${seen.status}`);
    const reply = await req(demoJar, "POST", `/api/stories/${storyId}/reply`, { body: "nice story!" });
    assert(reply.status === 201 && reply.json?.data?.conversationId, "story reply creates DM", `${reply.status} ${reply.text.slice(0, 300)}`);
  }

  // Explore + reels + search
  {
    const ex = await req(demoJar, "GET", "/api/explore?limit=5");
    assert(ex.status === 200 && Array.isArray(ex.json?.data?.posts) && Array.isArray(ex.json?.data?.trendingTags), "GET /api/explore", `${ex.status}`);
    const reels = await req(demoJar, "GET", "/api/reels?limit=5");
    assert(reels.status === 200 && Array.isArray(reels.json?.data?.posts), "GET /api/reels", `${reels.status}`);
    assert(reels.json.data.posts.every((p) => p.type === "reel"), "reels only type=reel");
    const search = await req(demoJar, "GET", "/api/search?q=maya&limit=10");
    assert(search.status === 200 && search.json.data.users.some((u) => u.username === "maya.frames"), "search finds maya", `${search.status}`);
    const evil = await req(demoJar, "GET", `/api/search?q=${encodeURIComponent(".*")}&limit=10`);
    assert(evil.status === 200, "search q=.* escaped (200, no crash)", `${evil.status}`);
    assert(!evil.json.data.users.some((u) => u.username === "maya.frames") || evil.json.data.users.length === 0, "search q=.* does not match-all");
  }

  // Follow toggle + profile + lists
  {
    const prof = await req(demoJar, "GET", "/api/users/sofia.wanders");
    assert(prof.status === 200 && prof.json?.data?.user?.username === "sofia.wanders", "GET profile", `${prof.status}`);
    const before = prof.json.data.user.followerCount;
    const f1 = await req(jar, "POST", "/api/users/sofia.wanders/follow");
    assert(f1.status === 200 && typeof f1.json?.data?.following === "boolean", "follow toggle", `${f1.status} ${f1.text.slice(0, 200)}`);
    const f2 = await req(jar, "POST", "/api/users/sofia.wanders/follow");
    assert(f2.status === 200 && f2.json.data.following !== f1.json.data.following, "follow toggles back", `${f2.status}`);
    const self = await req(jar, "POST", `/api/users/${fresh.username}/follow`);
    assert(self.status === 400, "self-follow 400", `${self.status}`);
    const followers = await req(demoJar, "GET", "/api/users/sofia.wanders/followers?limit=5");
    assert(followers.status === 200 && Array.isArray(followers.json?.data?.users), "GET followers list", `${followers.status}`);
    const missing = await req(demoJar, "GET", "/api/users/no.such.user");
    assert(missing.status === 404, "missing profile 404", `${missing.status}`);
    void before;
  }

  // DMs: create conversation, send, read; non-participant 404
  {
    const meRes = await req(jar, "GET", "/api/auth/me");
    const myId = meRes.json.data.user.id;
    const demoMe = await req(demoJar, "GET", "/api/auth/me");
    const demoId = demoMe.json.data.user.id;
    const conv = await req(jar, "POST", "/api/conversations", { userId: demoId });
    assert(conv.status === 201 && conv.json?.data?.conversation?.id, "POST conversation 201", `${conv.status} ${conv.text.slice(0, 300)}`);
    const convId = conv.json.data.conversation.id;
    const msg = await req(jar, "POST", `/api/conversations/${convId}/messages`, { body: "smoke dm hello" });
    assert(msg.status === 201 && msg.json?.data?.message?.body === "smoke dm hello", "send DM 201", `${msg.status}`);
    const read = await req(demoJar, "GET", `/api/conversations/${convId}/messages?limit=10`);
    assert(read.status === 200 && read.json.data.messages.some((m) => m.body === "smoke dm hello"), "DM visible to other participant", `${read.status}`);
    // third party (sofia) must get 404
    const sofiaJar = new Jar();
    await req(sofiaJar, "POST", "/api/auth/login", { email: "sofia.wanders@example.test", password: "Demo1234!" });
    const intruder = await req(sofiaJar, "GET", `/api/conversations/${convId}/messages`);
    assert(intruder.status === 404, "non-participant DM hidden 404", `${intruder.status}`);
    void myId;
  }

  // Notifications + read-all + insights + suggestions + close friends
  {
    const notifs = await req(demoJar, "GET", "/api/notifications?limit=10");
    assert(notifs.status === 200 && Array.isArray(notifs.json?.data?.notifications), "GET notifications", `${notifs.status}`);
    const readAll = await req(demoJar, "POST", "/api/notifications/read");
    assert(readAll.status === 200, "mark notifications read", `${readAll.status}`);
    const insights = await req(demoJar, "GET", "/api/insights");
    assert(insights.status === 200 && insights.json?.data?.totals && Array.isArray(insights.json?.data?.byHour), "GET insights", `${insights.status}`);
    const sugg = await req(demoJar, "GET", "/api/users/me/suggestions");
    assert(sugg.status === 200 && Array.isArray(sugg.json?.data?.suggestions), "GET suggestions", `${sugg.status}`);
    const cf = await req(demoJar, "GET", "/api/users/me/close-friends");
    assert(cf.status === 200 && Array.isArray(cf.json?.data?.closeFriends), "GET close friends", `${cf.status}`);
  }

  // Profile edit + locked fields
  {
    const patch = await req(jar, "PATCH", "/api/users/me", { bio: "smoke bio updated" });
    assert(patch.status === 200 && patch.json?.data?.user?.bio === "smoke bio updated", "PATCH profile", `${patch.status} ${patch.text.slice(0, 300)}`);
    const locked = await req(jar, "PATCH", "/api/users/me", { followerCount: 9999 });
    assert(locked.status === 400, "PATCH locked field 400", `${locked.status}`);
    const empty = await req(jar, "PATCH", "/api/users/me", {});
    assert(empty.status === 400, "PATCH empty 400", `${empty.status}`);
  }

  // Remix
  {
    const target = firstPostId;
    const r = await req(jar, "POST", `/api/posts/${target}/remix`, { caption: "smoke remix" });
    assert(r.status === 201 && r.json?.data?.post?.remixOf, "POST remix 201 with remixOf", `${r.status} ${r.text.slice(0, 300)}`);
  }

  // Owner delete own post -> 200 then 404
  {
    const del = await req(jar, "DELETE", `/api/posts/${createdPostId}`);
    assert(del.status === 200, "owner deletes own post", `${del.status}`);
    const gone = await req(jar, "GET", `/api/posts/${createdPostId}`);
    assert(gone.status === 404, "deleted post 404", `${gone.status}`);
  }

  // Private account follow requests (issue #2): request -> hidden -> accept/decline
  {
    // Fresh user goes private, then demo requests to follow.
    const priv = await req(jar, "PATCH", "/api/users/me", { isPrivate: true });
    assert(priv.status === 200 && priv.json?.data?.user?.isPrivate === true, "fresh user goes private", `${priv.status} ${priv.text.slice(0, 200)}`);
    const profBefore = await req(demoJar, "GET", `/api/users/${fresh.username}`);
    assert(profBefore.status === 200 && profBefore.json.data.user.isPrivate === true, "private profile header visible", `${profBefore.status}`);
    const followersBefore = profBefore.json.data.user.followerCount;
    const req1 = await req(demoJar, "POST", `/api/users/${fresh.username}/follow`);
    assert(req1.status === 200 && req1.json?.data?.requested === true && req1.json?.data?.following === false, "follow private -> requested (not following)", `${req1.status} ${req1.text.slice(0, 200)}`);
    assert(req1.json.data.followerCount === followersBefore, "pending request does not change followerCount", `${req1.json.data.followerCount} vs ${followersBefore}`);
    // Requester sees no posts; profile posts tab is the private empty state.
    const postsAsRequester = await req(demoJar, "GET", `/api/users/${fresh.username}/posts?tab=posts&limit=10`);
    assert(postsAsRequester.status === 200 && postsAsRequester.json.data.posts.length === 0 && postsAsRequester.json.data.isPrivate === true, "requester sees no private posts", `${postsAsRequester.status} ${postsAsRequester.text.slice(0, 200)}`);
    // Owner sees the pending request + a follow_request notification.
    const list = await req(jar, "GET", "/api/users/me/follow-requests?limit=10");
    assert(list.status === 200 && list.json.data.requests.some((r) => r.user.username === "maya.frames"), "owner lists pending request", `${list.status} ${list.text.slice(0, 300)}`);
    const notifs = await req(jar, "GET", "/api/notifications?limit=10");
    assert(notifs.json.data.notifications.some((n) => n.type === "follow_request"), "owner gets follow_request notification", `${notifs.text.slice(0, 300)}`);
    // Non-owner cannot decide someone else's request (ownership-hiding 404).
    const sofiaJar2 = new Jar();
    await req(sofiaJar2, "POST", "/api/auth/login", { email: "sofia.wanders@example.test", password: "Demo1234!" });
    const foreign = await req(sofiaJar2, "POST", "/api/users/me/follow-requests/maya.frames/accept");
    assert(foreign.status === 404, "foreign accept hidden 404", `${foreign.status}`);
    // Accept -> counts move once, requester now sees posts.
    const acc = await req(jar, "POST", "/api/users/me/follow-requests/maya.frames/accept");
    assert(acc.status === 200 && acc.json?.data?.following === true, "owner accepts request", `${acc.status} ${acc.text.slice(0, 200)}`);
    assert(acc.json.data.followerCount === followersBefore + 1, "accept increments followerCount once", `${acc.json.data.followerCount} vs ${followersBefore}`);
    const again = await req(jar, "POST", "/api/users/me/follow-requests/maya.frames/accept");
    assert(again.status === 404, "double accept 404 (no double count)", `${again.status}`);
    const profAfter = await req(demoJar, "GET", `/api/users/${fresh.username}`);
    assert(profAfter.json.data.isFollowing === true && profAfter.json.data.requested === false, "requester isFollowing after accept", `${profAfter.text.slice(0, 200)}`);
    // Decline path: fresh user requests demo (demo is public -> accepted follow,
    // so instead verify decline on a second private requester below).
    const priv2Jar = new Jar();
    const suffix2 = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
    await req(priv2Jar, "POST", "/api/auth/register", { email: `priv2.${suffix2}@example.test`, password: "SmokePass123!", username: `priv2.${suffix2}`.slice(0, 30), displayName: "Private Two" });
    await req(priv2Jar, "PATCH", "/api/users/me", { isPrivate: true });
    const me2 = await req(priv2Jar, "GET", "/api/auth/me");
    const priv2Name = me2.json.data.user.username;
    const req2 = await req(demoJar, "POST", `/api/users/${priv2Name}/follow`);
    assert(req2.json?.data?.requested === true, "second private request created", `${req2.status}`);
    const dec = await req(priv2Jar, "POST", "/api/users/me/follow-requests/maya.frames/decline");
    assert(dec.status === 200 && dec.json?.data?.declined === true, "owner declines request", `${dec.status} ${dec.text.slice(0, 200)}`);
    const profDeclined = await req(demoJar, "GET", `/api/users/${priv2Name}`);
    assert(profDeclined.json.data.isFollowing === false && profDeclined.json.data.requested === false, "declined requester not following/requested", `${profDeclined.text.slice(0, 200)}`);
    const reReq = await req(demoJar, "POST", `/api/users/${priv2Name}/follow`);
    assert(reReq.json?.data?.requested === true, "declined requester can re-request", `${reReq.status}`);
    const cancel = await req(demoJar, "POST", `/api/users/${priv2Name}/follow`);
    assert(cancel.json?.data?.requested === false && cancel.json?.data?.following === false, "toggle cancels pending request", `${cancel.status} ${cancel.text.slice(0, 200)}`);
    // Going public auto-accepts pending requests.
    const req3 = await req(demoJar, "POST", `/api/users/${priv2Name}/follow`);
    assert(req3.json?.data?.requested === true, "re-request before going public", `${req3.status}`);
    const pub = await req(priv2Jar, "PATCH", "/api/users/me", { isPrivate: false });
    assert(pub.status === 200 && pub.json?.data?.user?.isPrivate === false, "owner goes public", `${pub.status}`);
    const profPublic = await req(demoJar, "GET", `/api/users/${priv2Name}`);
    assert(profPublic.json.data.isFollowing === true && profPublic.json.data.requested === false, "going public auto-accepts pending request", `${profPublic.text.slice(0, 200)}`);
    // Restore fresh user to public for later smoke steps.
    await req(jar, "PATCH", "/api/users/me", { isPrivate: false });
  }

  // Saved collections (issue #8): CRUD, filing, sharing, ownership hiding
  {
    const created = await req(jar, "POST", "/api/users/me/collections", { title: "Smoke inspo", isShared: false });
    assert(created.status === 201 && created.json?.data?.collection?.id, "POST collection 201", `${created.status} ${created.text.slice(0, 300)}`);
    const colId = created.json.data.collection.id;
    assert(created.json.data.collection.title === "Smoke inspo" && created.json.data.collection.postCount === 0, "collection starts empty");
    const emptyTitle = await req(jar, "POST", "/api/users/me/collections", { title: "   " });
    assert(emptyTitle.status === 400, "empty collection title 400", `${emptyTitle.status}`);
    const longTitle = await req(jar, "POST", "/api/users/me/collections", { title: "x".repeat(41) });
    assert(longTitle.status === 400, "overlong collection title 400", `${longTitle.status}`);

    // Save a post directly into the collection via toggleSave body.
    const filed = await req(jar, "POST", `/api/posts/${firstPostId}/save`, { collectionId: colId });
    assert(filed.status === 200 && filed.json?.data?.saved === true && filed.json?.data?.collectionId === colId, "save filed into collection", `${filed.status} ${filed.text.slice(0, 200)}`);
    // Re-filing the same post is a move, not a duplicate.
    const refiled = await req(jar, "POST", `/api/posts/${firstPostId}/save`, { collectionId: colId });
    assert(refiled.status === 200 && refiled.json?.data?.saved === true, "re-file same collection stays saved", `${refiled.status}`);

    const list = await req(jar, "GET", "/api/users/me/collections");
    const mine = list.json.data.collections.find((c) => c.id === colId);
    assert(list.status === 200 && mine && mine.postCount === 1, "list shows filed postCount=1", `${list.status} ${list.text.slice(0, 300)}`);
    assert(mine.covers.length === 1 && mine.covers[0].id === firstPostId, "cover tile is the filed post");

    const postsIn = await req(jar, "GET", `/api/users/me/collections/${colId}/posts?limit=10`);
    assert(postsIn.status === 200 && postsIn.json.data.posts.some((p) => p.id === firstPostId), "collection posts contain filed post", `${postsIn.status}`);

    // Private collection: another user gets 404 (ownership hiding).
    const foreignRead = await req(demoJar, "GET", `/api/users/me/collections/${colId}/posts?limit=10`);
    assert(foreignRead.status === 404, "private collection hidden from non-owner 404", `${foreignRead.status}`);
    const foreignPatch = await req(demoJar, "PATCH", `/api/users/me/collections/${colId}`, { title: "hijacked" });
    assert(foreignPatch.status === 404, "foreign PATCH hidden 404", `${foreignPatch.status}`);
    const foreignFile = await req(demoJar, "POST", `/api/users/me/collections/${colId}/posts/${firstPostId}`);
    assert(foreignFile.status === 404, "foreign file hidden 404", `${foreignFile.status}`);

    // Filing an unsaved post is rejected 400.
    const unsavedFile = await req(jar, "POST", `/api/users/me/collections/${colId}/posts/507f1f77bcf86cd799439011`);
    assert(unsavedFile.status === 400, "filing unsaved post 400", `${unsavedFile.status} ${unsavedFile.text.slice(0, 200)}`);

    // Rename + share: now readable by any logged-in user, still owner-mutable.
    const renamed = await req(jar, "PATCH", `/api/users/me/collections/${colId}`, { title: "Smoke inspo shared", isShared: true });
    assert(renamed.status === 200 && renamed.json.data.collection.title === "Smoke inspo shared" && renamed.json.data.collection.isShared === true, "rename + share collection", `${renamed.status} ${renamed.text.slice(0, 200)}`);
    const sharedRead = await req(demoJar, "GET", `/api/users/me/collections/${colId}/posts?limit=10`);
    assert(sharedRead.status === 200 && sharedRead.json.data.posts.some((p) => p.id === firstPostId), "shared collection readable by non-owner", `${sharedRead.status}`);
    const sharedList = await req(demoJar, "GET", `/api/users/${fresh.username}/collections`);
    assert(sharedList.status === 200 && sharedList.json.data.collections.some((c) => c.id === colId), "shared collection listed on owner profile", `${sharedList.status}`);
    const foreignPatch2 = await req(demoJar, "PATCH", `/api/users/me/collections/${colId}`, { title: "hijacked again" });
    assert(foreignPatch2.status === 404, "shared collection still owner-only mutable 404", `${foreignPatch2.status}`);

    // Unfile via DELETE keeps the save in the default Saved view.
    const unfiled = await req(jar, "DELETE", `/api/users/me/collections/${colId}/posts/${firstPostId}`);
    assert(unfiled.status === 200 && unfiled.json?.data?.filed === false, "unfile post from collection", `${unfiled.status} ${unfiled.text.slice(0, 200)}`);
    const savedTab = await req(jar, "GET", `/api/users/${fresh.username}/posts?tab=saved&limit=50`);
    assert(savedTab.json.data.posts.some((p) => p.id === firstPostId), "unfiled post still in default Saved", `${savedTab.status}`);

    // Re-file, then delete the collection: saves survive (uncategorized).
    await req(jar, "POST", `/api/users/me/collections/${colId}/posts/${firstPostId}`);
    const del = await req(jar, "DELETE", `/api/users/me/collections/${colId}`);
    assert(del.status === 200 && del.json?.data?.deleted === true && del.json?.data?.unfiled === 1, "delete collection unfiles its saves", `${del.status} ${del.text.slice(0, 200)}`);
    const savedAfter = await req(jar, "GET", `/api/users/${fresh.username}/posts?tab=saved&limit=50`);
    assert(savedAfter.json.data.posts.some((p) => p.id === firstPostId), "post still saved after collection delete", `${savedAfter.status}`);
    const goneList = await req(jar, "GET", "/api/users/me/collections");
    assert(!goneList.json.data.collections.some((c) => c.id === colId), "deleted collection gone from list");
    const goneRead = await req(jar, "GET", `/api/users/me/collections/${colId}/posts`);
    assert(goneRead.status === 404, "deleted collection posts 404", `${goneRead.status}`);
  }

  // Logout then reuse -> 401
  {
    const out = await req(jar, "POST", "/api/auth/logout");
    assert(out.status === 200, "logout 200", `${out.status}`);
    const reuse = await req(jar, "GET", "/api/feed");
    assert(reuse.status === 401, "reuse after logout 401", `${reuse.status}`);
  }

  console.log(`\nSMOKE PASS — ${passed} assertions`);
}

main().catch((err) => {
  console.error("SMOKE ERROR:", err);
  process.exit(1);
});
