import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { Post, Like, Save, Comment, User, Notification, Follow, Collection } from "@/lib/models";
import { ApiError, notFound } from "@/lib/errors";
import { cursorFilter, decodeCursor, encodeCursor } from "@/lib/pagination";
import {
  hydratePost,
  hydrateComment,
  publicUser,
  type HydratedPost,
  type HydratedComment,
  type UserDoc,
} from "@/lib/serialize";
import { publish } from "@/lib/events";
import type { createPostSchema, createCommentSchema } from "@/lib/schemas";
import type { z } from "zod";

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export function parseHashtags(caption: string): string[] {
  const tags = caption.match(/#([\p{L}\p{N}_]+)/gu) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    const tag = t.slice(1).toLowerCase();
    if (tag && !seen.has(tag) && out.length < 30) {
      seen.add(tag);
      out.push(tag);
    }
  }
  return out;
}

export function parseMentions(caption: string): string[] {
  const handles = caption.match(/@([a-zA-Z0-9._]{3,30})/g) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const h of handles) {
    const name = h.slice(1).toLowerCase();
    if (name && !seen.has(name) && out.length < 20) {
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

async function loadUsers(ids: string[]): Promise<Map<string, UserDoc>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const docs = await User.find({ _id: { $in: unique } })
    .select("username displayName bio link avatarHue isPrivate followerCount followingCount postCount")
    .lean();
  return new Map(docs.map((d) => [d._id.toString(), d as unknown as UserDoc]));
}

async function hydratePosts(posts: Awaited<ReturnType<typeof Post.find>>, meId: string): Promise<HydratedPost[]> {
  const list = posts as unknown as import("@/lib/models").PostDoc[];
  if (list.length === 0) return [];
  const postIds = list.map((p) => p._id.toString());
  const authorIds = list.map((p) => p.authorId.toString());
  const remixIds = list.map((p) => p.remixOf?.toString()).filter(Boolean) as string[];

  const [authors, likes, saves, remixPosts] = await Promise.all([
    loadUsers(authorIds),
    Like.find({ userId: meId, postId: { $in: postIds } }).select("postId").lean(),
    Save.find({ userId: meId, postId: { $in: postIds } }).select("postId").lean(),
    remixIds.length
      ? Post.find({ _id: { $in: remixIds } }).select("authorId").lean()
      : Promise.resolve([]),
  ]);

  const remixAuthorIds = (remixPosts as unknown as import("@/lib/models").PostDoc[]).map((p) =>
    p.authorId.toString(),
  );
  const remixAuthors = await loadUsers(remixAuthorIds);

  const likedIds = new Set(likes.map((l) => l.postId.toString()));
  const savedIds = new Set(saves.map((s) => s.postId.toString()));
  return list.map((p) => hydratePost(p, authors, likedIds, savedIds, remixAuthors));
}

async function notifyMentions(caption: string, actorId: string, postId: string, excludeSelf = true) {
  const mentions = parseMentions(caption);
  if (mentions.length === 0) return;
  const users = await User.find({ username: { $in: mentions } }).select("_id username").lean();
  for (const u of users) {
    if (excludeSelf && u._id.toString() === actorId) continue;
    await Notification.create({
      userId: u._id,
      actorId: new Types.ObjectId(actorId),
      type: "mention",
      postId: new Types.ObjectId(postId),
      preview: caption.slice(0, 200),
    });
  }
}

export async function createPost(meId: string, input: CreatePostInput) {
  await connectDB();
  let remixOf: Types.ObjectId | null = null;
  if (input.remixOf) {
    const original = await Post.findById(input.remixOf).select("_id authorId remixOf").lean();
    if (!original) throw notFound("Post");
    remixOf = (original.remixOf ?? original._id) as Types.ObjectId;
  }
  const post = await Post.create({
    authorId: new Types.ObjectId(meId),
    type: input.type,
    slides: input.slides,
    filter: input.filter,
    caption: input.caption,
    altText: input.altText,
    location: input.location,
    hashtags: parseHashtags(input.caption),
    mentions: parseMentions(input.caption),
    remixOf,
  });
  await User.updateOne({ _id: meId }, { $inc: { postCount: 1 } });
  await notifyMentions(input.caption, meId, post._id.toString());
  if (remixOf) {
    const original = await Post.findById(remixOf).select("authorId").lean();
    if (original && original.authorId.toString() !== meId) {
      await Notification.create({
        userId: original.authorId,
        actorId: new Types.ObjectId(meId),
        type: "remix",
        postId: post._id,
        preview: input.caption.slice(0, 200),
      });
    }
  }
  publish({ type: "post.created", entity: "post", entityId: post._id.toString(), actorId: meId });
  const [hydrated] = await hydratePosts([post.toObject()] as never, meId);
  return hydrated;
}

export async function getFeed(meId: string, cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const following = await Follow.find({ followerId: meId, status: "accepted" }).select("followeeId").lean();
  const authorIds = [meId, ...following.map((f) => f.followeeId.toString())];
  const cursor = decodeCursor(cursorRaw);
  const posts = await Post.find({ authorId: { $in: authorIds }, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;
  const last = page[page.length - 1];
  return {
    posts: await hydratePosts(page as never, meId),
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
  };
}

/**
 * Authors whose content `meId` may not see in discovery surfaces: private
 * accounts the viewer does not (accepted-)follow. Their own posts stay visible.
 */
async function hiddenPrivateAuthorIds(meId: string): Promise<string[]> {
  const [privates, accepted] = await Promise.all([
    User.find({ isPrivate: true, _id: { $ne: meId } }).select("_id").lean(),
    Follow.find({ followerId: meId, status: "accepted" }).select("followeeId").lean(),
  ]);
  const followed = new Set(accepted.map((f) => f.followeeId.toString()));
  return privates.map((u) => u._id.toString()).filter((id) => !followed.has(id));
}

export async function getExplore(meId: string, cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const cursor = decodeCursor(cursorRaw);
  const hidden = await hiddenPrivateAuthorIds(meId);
  const posts = await Post.find({
    type: { $ne: "reel" },
    ...(hidden.length ? { authorId: { $nin: hidden } } : {}),
    ...cursorFilter(cursor),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;
  const last = page[page.length - 1];

  const tagAgg = await Post.aggregate<{ _id: string; count: number }>([
    { $unwind: "$hashtags" },
    { $group: { _id: "$hashtags", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 12 },
  ]);

  return {
    posts: await hydratePosts(page as never, meId),
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
    trendingTags: tagAgg.map((t) => ({ tag: t._id, count: t.count })),
  };
}

export async function getReels(meId: string, cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const cursor = decodeCursor(cursorRaw);
  const hidden = await hiddenPrivateAuthorIds(meId);
  const posts = await Post.find({
    type: "reel",
    ...(hidden.length ? { authorId: { $nin: hidden } } : {}),
    ...cursorFilter(cursor),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;
  const last = page[page.length - 1];
  return {
    posts: await hydratePosts(page as never, meId),
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
  };
}

export async function remixPost(meId: string, postId: string, caption: string) {
  await connectDB();
  const original = await Post.findById(postId).select("_id slides filter type").lean();
  if (!original) throw notFound("Post");
  return createPost(meId, {
    type: "photo",
    slides: original.slides.map((s) => ({ scene: s.scene as never })),
    filter: original.filter as never,
    caption,
    altText: "",
    location: "",
    remixOf: postId,
  });
}

export async function getPostById(meId: string, postId: string): Promise<HydratedPost> {
  await connectDB();
  const post = await Post.findById(postId).lean();
  if (!post) throw notFound("Post");
  // Private author + non-follower: hide existence (ownership-hiding 404).
  if (post.authorId.toString() !== meId) {
    const author = await User.findById(post.authorId).select("isPrivate").lean();
    if (author?.isPrivate) {
      const accepted = await Follow.findOne({ followerId: meId, followeeId: post.authorId, status: "accepted" })
        .select("_id")
        .lean();
      if (!accepted) throw notFound("Post");
    }
  }
  const [hydrated] = await hydratePosts([post] as never, meId);
  return hydrated;
}

export async function toggleLike(meId: string, postId: string) {
  await connectDB();
  const post = await Post.findById(postId).select("_id authorId likeCount").lean();
  if (!post) throw notFound("Post");
  const existing = await Like.findOne({ userId: meId, postId }).select("_id").lean();
  let liked: boolean;
  if (existing) {
    await Like.deleteOne({ _id: existing._id });
    await Post.updateOne({ _id: postId }, { $inc: { likeCount: -1 } });
    liked = false;
  } else {
    await Like.create({ userId: new Types.ObjectId(meId), postId: new Types.ObjectId(postId) });
    await Post.updateOne({ _id: postId }, { $inc: { likeCount: 1 } });
    liked = true;
    if (post.authorId.toString() !== meId) {
      await Notification.create({
        userId: post.authorId,
        actorId: new Types.ObjectId(meId),
        type: "like",
        postId: new Types.ObjectId(postId),
      });
    }
  }
  const fresh = await Post.findById(postId).select("likeCount").lean();
  publish({ type: liked ? "post.liked" : "post.unliked", entity: "post", entityId: postId, actorId: meId });
  return { liked, likeCount: fresh?.likeCount ?? post.likeCount };
}

export async function toggleSave(meId: string, postId: string, collectionId?: string | null) {
  await connectDB();
  const post = await Post.findById(postId).select("_id").lean();
  if (!post) throw notFound("Post");
  // Optional filing target must be one of the caller's own collections.
  let target: Types.ObjectId | null = null;
  if (collectionId) {
    const collection = await Collection.findOne({ _id: collectionId, ownerId: meId }).select("_id").lean();
    if (!collection) throw notFound("Collection");
    target = collection._id as Types.ObjectId;
  }
  const existing = await Save.findOne({ userId: meId, postId }).select("_id collectionId").lean();
  if (existing) {
    // Already saved: an explicit collectionId re-files it (move semantics);
    // no collectionId means unsave, as before.
    if (collectionId !== undefined) {
      await Save.updateOne({ _id: existing._id }, { $set: { collectionId: target } });
      publish({ type: "post.saved", entity: "post", entityId: postId, actorId: meId });
      return { saved: true, collectionId: target ? target.toString() : null };
    }
    await Save.deleteOne({ _id: existing._id });
    return { saved: false, collectionId: null };
  }
  await Save.create({
    userId: new Types.ObjectId(meId),
    postId: new Types.ObjectId(postId),
    collectionId: target,
  });
  publish({ type: "post.saved", entity: "post", entityId: postId, actorId: meId });
  return { saved: true, collectionId: target ? target.toString() : null };
}

export async function sharePost(meId: string, postId: string) {
  await connectDB();
  const post = await Post.findByIdAndUpdate(
    postId,
    { $inc: { shareCount: 1 } },
    { new: true },
  )
    .select("shareCount")
    .lean();
  if (!post) throw notFound("Post");
  publish({ type: "post.shared", entity: "post", entityId: postId, actorId: meId });
  return { shareCount: post.shareCount };
}

export async function deletePost(meId: string, postId: string): Promise<void> {
  await connectDB();
  const post = await Post.findById(postId).select("_id authorId").lean();
  // Ownership hiding: non-owners get 404, existence must not leak.
  if (!post || post.authorId.toString() !== meId) throw notFound("Post");
  await Promise.all([
    Post.deleteOne({ _id: postId }),
    Like.deleteMany({ postId }),
    Save.deleteMany({ postId }),
    Comment.deleteMany({ postId }),
    Notification.deleteMany({ postId }),
  ]);
  await User.updateOne({ _id: meId }, { $inc: { postCount: -1 } });
  publish({ type: "post.deleted", entity: "post", entityId: postId, actorId: meId });
}

export async function addComment(meId: string, postId: string, input: CreateCommentInput) {
  await connectDB();
  const post = await Post.findById(postId).select("_id authorId").lean();
  if (!post) throw notFound("Post");
  let parentId: Types.ObjectId | null = null;
  if (input.parentId) {
    const parent = await Comment.findOne({ _id: input.parentId, postId }).select("_id parentId").lean();
    if (!parent) throw new ApiError("Parent comment not found on this post.", 400, "validation");
    // Replies to replies flatten onto the top-level comment.
    parentId = (parent.parentId ?? parent._id) as Types.ObjectId;
  }
  const comment = await Comment.create({
    postId: new Types.ObjectId(postId),
    authorId: new Types.ObjectId(meId),
    body: input.body,
    parentId,
  });
  await Post.updateOne({ _id: postId }, { $inc: { commentCount: 1 } });
  if (post.authorId.toString() !== meId) {
    await Notification.create({
      userId: post.authorId,
      actorId: new Types.ObjectId(meId),
      type: "comment",
      postId: new Types.ObjectId(postId),
      commentId: comment._id,
      preview: input.body.slice(0, 200),
    });
  }
  await notifyMentions(input.body, meId, postId);
  publish({ type: "comment.created", entity: "comment", entityId: comment._id.toString(), actorId: meId });
  const authors = await loadUsers([meId]);
  return hydrateComment(comment.toObject() as never, authors);
}

export async function getComments(meId: string, postId: string, cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const post = await Post.findById(postId).select("_id").lean();
  if (!post) throw notFound("Post");
  const cursor = decodeCursor(cursorRaw);
  const comments = await Comment.find({ postId, parentId: null, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = comments.length > limit;
  const page = (hasMore ? comments.slice(0, limit) : comments) as unknown as import("@/lib/models").CommentDoc[];
  const last = page[page.length - 1];

  const replies = page.length
    ? await Comment.find({ postId, parentId: { $in: page.map((c) => c._id) } })
        .sort({ createdAt: 1, _id: 1 })
        .limit(500)
        .lean()
    : [];
  const replyDocs = replies as unknown as import("@/lib/models").CommentDoc[];

  const authorIds = [
    ...page.map((c) => c.authorId.toString()),
    ...replyDocs.map((c) => c.authorId.toString()),
  ];
  const authors = await loadUsers(authorIds);

  const hydrated = page.map((c) => hydrateComment(c, authors));
  const byId = new Map(hydrated.map((h) => [h.id, h]));
  for (const r of replyDocs) {
    const parent = r.parentId ? byId.get(r.parentId.toString()) : undefined;
    if (parent) parent.replies.push(hydrateComment(r, authors));
  }

  return {
    comments: hydrated,
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
  };
}

export async function getUserPosts(meId: string, username: string, tab: string, cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const user = await User.findOne({ username }).select("_id isPrivate").lean();
  if (!user) throw notFound("User");
  const cursor = decodeCursor(cursorRaw);

  // Private account: non-followers (incl. pending requesters) see no posts.
  // The profile header stays visible; the grid renders the private empty state.
  if (tab === "posts" && user.isPrivate && user._id.toString() !== meId) {
    const accepted = await Follow.findOne({ followerId: meId, followeeId: user._id, status: "accepted" })
      .select("_id")
      .lean();
    if (!accepted) return { posts: [] as HydratedPost[], nextCursor: null, isPrivate: true };
  }

  if (tab === "saved") {
    if (user._id.toString() !== meId) throw notFound("User");
    const saves = await Save.find({ userId: meId, ...cursorFilter(cursor) })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();
    const hasMore = saves.length > limit;
    const page = hasMore ? saves.slice(0, limit) : saves;
    const last = page[page.length - 1];
    const posts = page.length
      ? await Post.find({ _id: { $in: page.map((s) => s.postId) } }).lean()
      : [];
    const byId = new Map(posts.map((p) => [p._id.toString(), p]));
    const ordered = page.map((s) => byId.get(s.postId.toString())).filter(Boolean);
    return {
      posts: await hydratePosts(ordered as never, meId),
      nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
    };
  }

  if (tab === "liked") {
    if (user._id.toString() !== meId) throw notFound("User");
    const likes = await Like.find({ userId: meId, ...cursorFilter(cursor) })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();
    const hasMore = likes.length > limit;
    const page = hasMore ? likes.slice(0, limit) : likes;
    const last = page[page.length - 1];
    const posts = page.length
      ? await Post.find({ _id: { $in: page.map((l) => l.postId) } }).lean()
      : [];
    const byId = new Map(posts.map((p) => [p._id.toString(), p]));
    const ordered = page.map((l) => byId.get(l.postId.toString())).filter(Boolean);
    return {
      posts: await hydratePosts(ordered as never, meId),
      nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
    };
  }

  const posts = await Post.find({ authorId: user._id, type: { $ne: "reel" }, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = posts.length > limit;
  const page = hasMore ? posts.slice(0, limit) : posts;
  const last = page[page.length - 1];
  return {
    posts: await hydratePosts(page as never, meId),
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
  };
}

export async function getMyPosts(meId: string, tab: "saved" | "liked", cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const me = await User.findById(meId).select("username").lean();
  if (!me) throw notFound("User");
  return getUserPosts(meId, me.username, tab, cursorRaw, limit);
}

export { publicUser };
export type { HydratedComment };
