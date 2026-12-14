import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Collection, Post, Save, User, type CollectionDoc } from "@/lib/models";
import { ApiError, notFound } from "@/lib/errors";
import { cursorFilter, decodeCursor, encodeCursor } from "@/lib/pagination";
import { hydratePost, publicUser, type HydratedPost, type PublicUser, type UserDoc } from "@/lib/serialize";
import { publish } from "@/lib/events";
import type { createCollectionSchema, updateCollectionSchema } from "@/lib/schemas";
import type { z } from "zod";

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
export type UpdateCollectionInput = z.infer<typeof updateCollectionSchema>;

export type HydratedCollection = {
  id: string;
  title: string;
  isShared: boolean;
  owner: PublicUser;
  postCount: number;
  /** First up-to-4 saved posts (newest first) — cover tiles for the grid. */
  covers: HydratedPost[];
  createdAt: string;
};

async function loadUsers(ids: string[]): Promise<Map<string, UserDoc>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const docs = await User.find({ _id: { $in: unique } })
    .select("username displayName bio link avatarHue isPrivate followerCount followingCount postCount")
    .lean();
  return new Map(docs.map((d) => [d._id.toString(), d as unknown as UserDoc]));
}

async function hydratePostsForViewer(posts: Awaited<ReturnType<typeof Post.find>>, meId: string): Promise<HydratedPost[]> {
  const list = posts as unknown as import("@/lib/models").PostDoc[];
  if (list.length === 0) return [];
  const postIds = list.map((p) => p._id.toString());
  const [authors, likes, saves] = await Promise.all([
    loadUsers(list.map((p) => p.authorId.toString())),
    import("@/lib/models").then((m) => m.Like.find({ userId: meId, postId: { $in: postIds } }).select("postId").lean()),
    Save.find({ userId: meId, postId: { $in: postIds } }).select("postId").lean(),
  ]);
  const likedIds = new Set(likes.map((l) => l.postId.toString()));
  const savedIds = new Set(saves.map((s) => s.postId.toString()));
  return list.map((p) => hydratePost(p, authors, likedIds, savedIds, new Map()));
}

async function hydrateCollection(c: CollectionDoc, meId: string, owners: Map<string, UserDoc>): Promise<HydratedCollection> {
  const owner = owners.get(c.ownerId.toString());
  const [postCount, coverSaves] = await Promise.all([
    Save.countDocuments({ userId: c.ownerId, collectionId: c._id }),
    Save.find({ userId: c.ownerId, collectionId: c._id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(4)
      .lean(),
  ]);
  const coverPosts = coverSaves.length
    ? await Post.find({ _id: { $in: coverSaves.map((s) => s.postId) } }).lean()
    : [];
  const byId = new Map(coverPosts.map((p) => [p._id.toString(), p]));
  const ordered = coverSaves.map((s) => byId.get(s.postId.toString())).filter(Boolean);
  return {
    id: c._id.toString(),
    title: c.title,
    isShared: c.isShared,
    owner: owner
      ? publicUser(owner)
      : { id: c.ownerId.toString(), username: "unknown", displayName: "", bio: "", link: "", avatarHue: 210, isPrivate: false, followerCount: 0, followingCount: 0, postCount: 0 },
    postCount,
    covers: await hydratePostsForViewer(ordered as never, meId),
    createdAt: c.createdAt.toISOString(),
  };
}

/** Owner-only lookup with ownership hiding: foreign ids are 404s. */
async function loadOwnedCollection(meId: string, collectionId: string): Promise<CollectionDoc> {
  const collection = await Collection.findOne({ _id: collectionId, ownerId: meId }).lean();
  if (!collection) throw notFound("Collection");
  return collection as unknown as CollectionDoc;
}

export async function createCollection(meId: string, input: CreateCollectionInput): Promise<HydratedCollection> {
  await connectDB();
  const collection = await Collection.create({
    ownerId: new Types.ObjectId(meId),
    title: input.title,
    isShared: input.isShared,
  });
  publish({ type: "collection.created", entity: "collection", entityId: collection._id.toString(), actorId: meId });
  const owners = await loadUsers([meId]);
  return hydrateCollection(collection.toObject() as never, meId, owners);
}

export async function listMyCollections(meId: string): Promise<{ collections: HydratedCollection[] }> {
  await connectDB();
  const rows = await Collection.find({ ownerId: meId }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
  const owners = await loadUsers(rows.map((r) => r.ownerId.toString()));
  const collections = await Promise.all(
    rows.map((r) => hydrateCollection(r as unknown as CollectionDoc, meId, owners)),
  );
  return { collections };
}

export async function updateCollection(meId: string, collectionId: string, input: UpdateCollectionInput): Promise<HydratedCollection> {
  await connectDB();
  const existing = await loadOwnedCollection(meId, collectionId);
  const patch: Record<string, unknown> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.isShared !== undefined) patch.isShared = input.isShared;
  if (Object.keys(patch).length === 0) throw new ApiError("Nothing to update.", 400, "validation");
  const updated = await Collection.findByIdAndUpdate(existing._id, { $set: patch }, { new: true }).lean();
  if (!updated) throw notFound("Collection");
  publish({ type: "collection.updated", entity: "collection", entityId: collectionId, actorId: meId });
  const owners = await loadUsers([meId]);
  return hydrateCollection(updated as unknown as CollectionDoc, meId, owners);
}

export async function deleteCollection(meId: string, collectionId: string): Promise<{ deleted: true; unfiled: number }> {
  await connectDB();
  const existing = await loadOwnedCollection(meId, collectionId);
  // Deleting a collection unfiles its saves — the posts stay saved (default).
  const res = await Save.updateMany(
    { userId: meId, collectionId: existing._id },
    { $set: { collectionId: null } },
  );
  await Collection.deleteOne({ _id: existing._id });
  publish({ type: "collection.deleted", entity: "collection", entityId: collectionId, actorId: meId });
  return { deleted: true, unfiled: res.modifiedCount };
}

/**
 * File/unfile a post in one of my collections. The post must already be
 * saved (save it first); filing moves it — a post lives in ≤1 collection.
 */
export async function setSaveCollection(meId: string, collectionId: string, postId: string, filed: boolean) {
  await connectDB();
  const collection = await loadOwnedCollection(meId, collectionId);
  const save = await Save.findOne({ userId: meId, postId }).select("_id collectionId").lean();
  if (!save) throw new ApiError("Save the post before filing it in a collection.", 400, "validation");
  const next = filed ? collection._id : null;
  if ((save.collectionId?.toString() ?? null) !== (next ? next.toString() : null)) {
    await Save.updateOne({ _id: save._id }, { $set: { collectionId: next } });
  }
  publish({ type: filed ? "collection.post_filed" : "collection.post_unfiled", entity: "collection", entityId: collectionId, actorId: meId });
  return { filed, collectionId: filed ? collectionId : null };
}

export async function getCollectionPosts(meId: string, collectionId: string, cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const collection = await Collection.findById(collectionId).lean();
  if (!collection) throw notFound("Collection");
  const isOwner = collection.ownerId.toString() === meId;
  // Private collections are owner-only (404 for everyone else); shared
  // collections are readable by any logged-in user.
  if (!isOwner && !collection.isShared) throw notFound("Collection");
  const cursor = decodeCursor(cursorRaw);
  const saves = await Save.find({ userId: collection.ownerId, collectionId: collection._id, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = saves.length > limit;
  const page = hasMore ? saves.slice(0, limit) : saves;
  const last = page[page.length - 1];
  const posts = page.length ? await Post.find({ _id: { $in: page.map((s) => s.postId) } }).lean() : [];
  const byId = new Map(posts.map((p) => [p._id.toString(), p]));
  const ordered = page.map((s) => byId.get(s.postId.toString())).filter(Boolean);
  return {
    collection: {
      id: collection._id.toString(),
      title: collection.title,
      isShared: collection.isShared,
      ownerId: collection.ownerId.toString(),
      isOwner,
    },
    posts: await hydratePostsForViewer(ordered as never, meId),
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
  };
}

/** Public list of a user's shared collections (profile Collections section). */
export async function listSharedCollections(username: string, meId: string): Promise<{ collections: HydratedCollection[] }> {
  await connectDB();
  const owner = await User.findOne({ username }).select("_id").lean();
  if (!owner) throw notFound("User");
  const rows = await Collection.find({ ownerId: owner._id, isShared: true })
    .sort({ createdAt: -1, _id: -1 })
    .limit(50)
    .lean();
  const owners = await loadUsers(rows.map((r) => r.ownerId.toString()));
  const collections = await Promise.all(
    rows.map((r) => hydrateCollection(r as unknown as CollectionDoc, meId, owners)),
  );
  return { collections };
}
