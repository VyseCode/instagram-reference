import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { User, Follow, Story, StoryView, Notification, Conversation, Message } from "@/lib/models";
import { ApiError, notFound } from "@/lib/errors";
import { cursorFilter, decodeCursor, encodeCursor } from "@/lib/pagination";
import { escapeRegex, hydrateStory, publicUser, type HydratedStory, type PublicUser, type UserDoc } from "@/lib/serialize";
import { publish } from "@/lib/events";
import type { createStorySchema } from "@/lib/schemas";
import type { z } from "zod";

export type CreateStoryInput = z.infer<typeof createStorySchema>;

async function loadUsers(ids: string[]): Promise<Map<string, UserDoc>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const docs = await User.find({ _id: { $in: unique } })
    .select("username displayName bio link avatarHue isPrivate followerCount followingCount postCount closeFriends")
    .lean();
  return new Map(docs.map((d) => [d._id.toString(), d as unknown as UserDoc]));
}

export async function getProfile(meId: string, username: string) {
  await connectDB();
  const user = await User.findOne({ username }).lean();
  if (!user) throw notFound("User");
  const isMe = user._id.toString() === meId;
  const following = isMe
    ? false
    : Boolean(await Follow.findOne({ followerId: meId, followeeId: user._id }).select("_id").lean());
  return {
    user: publicUser(user),
    isMe,
    isFollowing: following,
    isCloseFriend: false,
  };
}

export async function toggleFollow(meId: string, username: string) {
  await connectDB();
  const target = await User.findOne({ username }).select("_id followerCount").lean();
  if (!target) throw notFound("User");
  if (target._id.toString() === meId) {
    throw new ApiError("You cannot follow yourself.", 400, "validation");
  }
  const existing = await Follow.findOne({ followerId: meId, followeeId: target._id }).select("_id").lean();
  let following: boolean;
  if (existing) {
    await Follow.deleteOne({ _id: existing._id });
    await Promise.all([
      User.updateOne({ _id: target._id }, { $inc: { followerCount: -1 } }),
      User.updateOne({ _id: meId }, { $inc: { followingCount: -1 } }),
    ]);
    following = false;
  } else {
    await Follow.create({
      followerId: new Types.ObjectId(meId),
      followeeId: target._id,
    });
    await Promise.all([
      User.updateOne({ _id: target._id }, { $inc: { followerCount: 1 } }),
      User.updateOne({ _id: meId }, { $inc: { followingCount: 1 } }),
    ]);
    await Notification.create({
      userId: target._id,
      actorId: new Types.ObjectId(meId),
      type: "follow",
    });
    following = true;
  }
  const fresh = await User.findById(target._id).select("followerCount").lean();
  publish({ type: following ? "user.followed" : "user.unfollowed", entity: "user", entityId: target._id.toString(), actorId: meId });
  return { following, followerCount: fresh?.followerCount ?? target.followerCount };
}

export async function getFollowList(meId: string, username: string, kind: "followers" | "following", cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const user = await User.findOne({ username }).select("_id").lean();
  if (!user) throw notFound("User");
  const cursor = decodeCursor(cursorRaw);
  const filter =
    kind === "followers"
      ? { followeeId: user._id, ...cursorFilter(cursor) }
      : { followerId: user._id, ...cursorFilter(cursor) };
  const rows = await Follow.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean();
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const ids = page.map((r) => (kind === "followers" ? r.followerId : r.followeeId).toString());
  const users = await loadUsers(ids);
  const myFollows = await Follow.find({ followerId: meId, followeeId: { $in: ids } }).select("followeeId").lean();
  const followingSet = new Set(myFollows.map((f) => f.followeeId.toString()));
  const list = ids
    .map((id) => users.get(id))
    .filter(Boolean)
    .map((u) => ({
      user: publicUser(u as UserDoc),
      isFollowing: u!._id.toString() === meId ? false : followingSet.has(u!._id.toString()),
      isMe: u!._id.toString() === meId,
    }));
  return {
    users: list,
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
  };
}

export type Suggestion = { user: PublicUser; reason: string };

export async function getSuggestions(meId: string, limit = 5): Promise<Suggestion[]> {
  await connectDB();
  const me = await User.findById(meId).select("_id closeFriends").lean();
  if (!me) return [];
  const following = await Follow.find({ followerId: meId }).select("followeeId").lean();
  const followingIds = new Set(following.map((f) => f.followeeId.toString()));

  // Candidates: people followed by people I follow (friends of friends), plus popular accounts.
  const myFolloweeIds = [...followingIds];
  const secondDegree = myFolloweeIds.length
    ? await Follow.find({ followerId: { $in: myFolloweeIds } }).select("followerId followeeId").lean()
    : [];
  const viaMap = new Map<string, string[]>();
  for (const row of secondDegree) {
    const followee = row.followeeId.toString();
    if (followee === meId || followingIds.has(followee)) continue;
    const arr = viaMap.get(followee) ?? [];
    arr.push(row.followerId.toString());
    viaMap.set(followee, arr);
  }

  const popular = await User.find({ _id: { $nin: [meId, ...myFolloweeIds] } })
    .sort({ followerCount: -1 })
    .limit(limit + 5)
    .select("_id")
    .lean();

  const candidateIds = [...new Set([...viaMap.keys(), ...popular.map((p) => p._id.toString())])].slice(0, limit + 5);
  if (candidateIds.length === 0) return [];
  const users = await loadUsers(candidateIds);

  const suggestions: Suggestion[] = [];
  for (const id of candidateIds) {
    const u = users.get(id);
    if (!u) continue;
    const via = viaMap.get(id) ?? [];
    let reason: string;
    if (via.length > 0) {
      const viaUser = users.get(via[0]) ?? (await loadUsers([via[0]])).get(via[0]);
      reason = viaUser ? `Followed by ${viaUser.username}` : "Followed by people you follow";
      if (via.length > 1) reason = `Followed by ${viaUser?.username ?? "someone you follow"} +${via.length - 1} more`;
    } else if (u.followerCount >= 1000) {
      reason = "Popular on Prism";
    } else {
      reason = "New to Prism";
    }
    suggestions.push({ user: publicUser(u), reason });
    if (suggestions.length >= limit) break;
  }
  return suggestions;
}

export async function toggleCloseFriend(meId: string, username: string) {
  await connectDB();
  const target = await User.findOne({ username }).select("_id").lean();
  if (!target) throw notFound("User");
  if (target._id.toString() === meId) {
    throw new ApiError("You cannot add yourself as a close friend.", 400, "validation");
  }
  const me = await User.findById(meId).select("closeFriends").lean();
  if (!me) throw notFound("User");
  const current = me.closeFriends.map((c: Types.ObjectId) => c.toString());
  const isClose = current.includes(target._id.toString());
  const next = isClose
    ? current.filter((id) => id !== target._id.toString())
    : [...current, target._id.toString()];
  await User.updateOne({ _id: meId }, { $set: { closeFriends: next } });
  return { isCloseFriend: !isClose, closeFriends: next };
}

export async function getCloseFriends(meId: string) {
  await connectDB();
  const me = await User.findById(meId).select("closeFriends").lean();
  if (!me) return [];
  const users = await loadUsers(me.closeFriends.map((c: Types.ObjectId) => c.toString()));
  return [...users.values()].map((u) => publicUser(u));
}

/* --------------------------------- Stories -------------------------------- */

export async function createStory(meId: string, input: CreateStoryInput): Promise<HydratedStory> {
  await connectDB();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const story = await Story.create({
    authorId: new Types.ObjectId(meId),
    scene: input.scene,
    filter: input.filter,
    caption: input.caption,
    audience: input.audience,
    expiresAt,
  });
  publish({ type: "story.created", entity: "story", entityId: story._id.toString(), actorId: meId });
  const authors = await loadUsers([meId]);
  return hydrateStory(story.toObject() as never, authors, new Set());
}

export async function getStories(meId: string): Promise<{ author: PublicUser; stories: HydratedStory[]; hasUnseen: boolean; isCloseFriends: boolean }[]> {
  await connectDB();
  const me = await User.findById(meId).select("_id closeFriends").lean();
  if (!me) return [];
  const following = await Follow.find({ followerId: meId }).select("followeeId").lean();
  const authorIds = [meId, ...following.map((f) => f.followeeId.toString())];

  const now = new Date();
  const stories = await Story.find({ authorId: { $in: authorIds }, expiresAt: { $gt: now } })
    .sort({ createdAt: -1, _id: -1 })
    .limit(200)
    .lean();

  // Close-friends audience: visible to author + users in author's closeFriends.
  const authorsMap = await loadUsers(authorIds);
  const visible = stories.filter((s) => {
    if (s.audience !== "close") return true;
    if (s.authorId.toString() === meId) return true;
    const author = authorsMap.get(s.authorId.toString());
    const cf = (author as unknown as { closeFriends?: Types.ObjectId[] })?.closeFriends ?? [];
    return cf.map((c) => c.toString()).includes(meId);
  });

  const storyIds = visible.map((s) => s._id.toString());
  const views = storyIds.length
    ? await StoryView.find({ userId: meId, storyId: { $in: storyIds } }).select("storyId").lean()
    : [];
  const seenIds = new Set(views.map((v) => v.storyId.toString()));

  const grouped = new Map<string, HydratedStory[]>();
  for (const s of visible) {
    const hydrated = hydrateStory(s as never, authorsMap, seenIds);
    const arr = grouped.get(s.authorId.toString()) ?? [];
    arr.push(hydrated);
    grouped.set(s.authorId.toString(), arr);
  }

  const result: { author: PublicUser; stories: HydratedStory[]; hasUnseen: boolean; isCloseFriends: boolean }[] = [];
  for (const [authorId, list] of grouped) {
    const author = authorsMap.get(authorId);
    if (!author) continue;
    const sorted = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    result.push({
      author: publicUser(author),
      stories: sorted,
      hasUnseen: sorted.some((s) => !s.seenByMe),
      isCloseFriends: sorted.some((s) => s.audience === "close"),
    });
  }
  // Own story first, then unseen authors, then seen.
  result.sort((a, b) => {
    const aMe = a.author.id === meId ? 0 : 1;
    const bMe = b.author.id === meId ? 0 : 1;
    if (aMe !== bMe) return aMe - bMe;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return 0;
  });
  return result;
}

async function loadVisibleStory(meId: string, storyId: string) {
  const story = await Story.findById(storyId).lean();
  if (!story || story.expiresAt <= new Date()) throw notFound("Story");
  if (story.audience === "close" && story.authorId.toString() !== meId) {
    const author = await User.findById(story.authorId).select("closeFriends").lean();
    const cf = (author?.closeFriends ?? []).map((c: Types.ObjectId) => c.toString());
    if (!cf.includes(meId)) throw notFound("Story");
  }
  return story;
}

export async function markStorySeen(meId: string, storyId: string) {
  await connectDB();
  await loadVisibleStory(meId, storyId);
  await StoryView.updateOne(
    { storyId: new Types.ObjectId(storyId), userId: new Types.ObjectId(meId) },
    { $setOnInsert: { storyId: new Types.ObjectId(storyId), userId: new Types.ObjectId(meId) } },
    { upsert: true },
  );
  return { seen: true };
}

export async function replyToStory(meId: string, storyId: string, body: string) {
  await connectDB();
  const story = await loadVisibleStory(meId, storyId);
  const authorId = story.authorId.toString();
  if (authorId === meId) {
    throw new ApiError("You cannot reply to your own story.", 400, "validation");
  }
  let conversation = await Conversation.findOne({
    participants: { $all: [new Types.ObjectId(meId), new Types.ObjectId(authorId)] },
  }).lean();
  if (!conversation) {
    const created = await Conversation.create({
      participants: [new Types.ObjectId(meId), new Types.ObjectId(authorId)],
    });
    conversation = created.toObject();
  }
  const message = await Message.create({
    conversationId: conversation._id,
    senderId: new Types.ObjectId(meId),
    body,
    readBy: [new Types.ObjectId(meId)],
  });
  await Conversation.updateOne(
    { _id: conversation._id },
    {
      $set: {
        lastMessageAt: message.createdAt,
        lastMessagePreview: body.slice(0, 200),
        lastMessageBy: new Types.ObjectId(meId),
      },
    },
  );
  await Notification.create({
    userId: new Types.ObjectId(authorId),
    actorId: new Types.ObjectId(meId),
    type: "story_reply",
    preview: body.slice(0, 200),
  });
  publish({ type: "story.replied", entity: "message", entityId: message._id.toString(), actorId: meId });
  return { conversationId: conversation._id.toString(), messageId: message._id.toString() };
}

/* ------------------------------ Notifications ----------------------------- */

export async function getNotifications(meId: string, cursorRaw: string | undefined, limit: number) {
  await connectDB();
  const cursor = decodeCursor(cursorRaw);
  const rows = await Notification.find({ userId: meId, ...cursorFilter(cursor) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const actors = await loadUsers(page.map((n) => n.actorId.toString()));
  const { hydrateNotification } = await import("@/lib/serialize");
  return {
    notifications: page.map((n) => hydrateNotification(n as never, actors)),
    nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id.toString()) : null,
  };
}

export async function markNotificationsRead(meId: string) {
  await connectDB();
  const res = await Notification.updateMany({ userId: meId, read: false }, { $set: { read: true } });
  return { updated: res.modifiedCount };
}

export async function getUnreadCounts(meId: string) {
  await connectDB();
  const [notifCount, convs] = await Promise.all([
    Notification.countDocuments({ userId: meId, read: false }),
    Conversation.find({ participants: meId }).select("_id").lean(),
  ]);
  const convIds = convs.map((c) => c._id);
  const dmCount = convIds.length
    ? await Message.countDocuments({
        conversationId: { $in: convIds },
        senderId: { $ne: new Types.ObjectId(meId) },
        readBy: { $nin: [new Types.ObjectId(meId)] },
      })
    : 0;
  return { notifications: notifCount, messages: dmCount };
}

/* ---------------------------------- Search -------------------------------- */

export async function searchAll(meId: string, q: string, limit: number) {
  await connectDB();
  const query = q.trim().slice(0, 100);
  if (query.length < 2) {
    const tagAgg = await import("@/lib/models").then((m) =>
      m.Post.aggregate<{ _id: string; count: number }>([
        { $unwind: "$hashtags" },
        { $group: { _id: "$hashtags", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 12 },
      ]),
    );
    return {
      users: [] as PublicUser[],
      tags: tagAgg.map((t) => ({ tag: t._id, count: t.count })),
      followingIds: [] as string[],
    };
  }
  const pattern = escapeRegex(query);
  const [users, tagAgg] = await Promise.all([
    User.find({
      $or: [
        { username: { $regex: pattern, $options: "i" } },
        { displayName: { $regex: pattern, $options: "i" } },
      ],
    })
      .sort({ followerCount: -1 })
      .limit(limit)
      .lean(),
    import("@/lib/models").then((m) =>
      m.Post.aggregate<{ _id: string; count: number }>([
        { $match: { hashtags: { $regex: pattern, $options: "i" } } },
        { $unwind: "$hashtags" },
        { $match: { hashtags: { $regex: pattern, $options: "i" } } },
        { $group: { _id: "$hashtags", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 10 },
      ]),
    ),
  ]);
  const ids = users.map((u) => u._id.toString());
  const follows = ids.length
    ? await Follow.find({ followerId: meId, followeeId: { $in: ids } }).select("followeeId").lean()
    : [];
  return {
    users: users.map((u) => publicUser(u as never)),
    tags: tagAgg.map((t) => ({ tag: t._id, count: t.count })),
    followingIds: follows.map((f) => f.followeeId.toString()),
  };
}
