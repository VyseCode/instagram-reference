import type { Types } from "mongoose";
import type { UserDoc, PostDoc, CommentDoc, StoryDoc, NotificationDoc, ConversationDoc, MessageDoc } from "@/lib/models";

export type { UserDoc };

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  link: string;
  avatarHue: number;
  isPrivate: boolean;
  followerCount: number;
  followingCount: number;
  postCount: number;
};

export function publicUser(u: UserDoc): PublicUser {
  return {
    id: u._id.toString(),
    username: u.username,
    displayName: u.displayName,
    bio: u.bio,
    link: u.link,
    avatarHue: u.avatarHue,
    isPrivate: u.isPrivate,
    followerCount: u.followerCount,
    followingCount: u.followingCount,
    postCount: u.postCount,
  };
}

export type HydratedPost = {
  id: string;
  author: PublicUser;
  type: string;
  slides: { scene: string }[];
  filter: string;
  caption: string;
  altText: string;
  location: string;
  hashtags: string[];
  mentions: string[];
  likeCount: number;
  commentCount: number;
  shareCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  remixOf: string | null;
  remixAuthor: PublicUser | null;
  createdAt: string;
};

export function hydratePost(
  p: PostDoc,
  authors: Map<string, UserDoc>,
  likedIds: Set<string>,
  savedIds: Set<string>,
  remixAuthors: Map<string, UserDoc>,
): HydratedPost {
  const author = authors.get(p.authorId.toString());
  const remixAuthorId = p.remixOf ? remixAuthors.get(p.remixOf.toString()) : undefined;
  return {
    id: p._id.toString(),
    author: author
      ? publicUser(author)
      : { id: p.authorId.toString(), username: "unknown", displayName: "", bio: "", link: "", avatarHue: 210, isPrivate: false, followerCount: 0, followingCount: 0, postCount: 0 },
    type: p.type,
    slides: p.slides.map((s) => ({ scene: s.scene })),
    filter: p.filter,
    caption: p.caption,
    altText: p.altText,
    location: p.location,
    hashtags: p.hashtags,
    mentions: p.mentions,
    likeCount: p.likeCount,
    commentCount: p.commentCount,
    shareCount: p.shareCount,
    likedByMe: likedIds.has(p._id.toString()),
    savedByMe: savedIds.has(p._id.toString()),
    remixOf: p.remixOf ? p.remixOf.toString() : null,
    remixAuthor: remixAuthorId ? publicUser(remixAuthorId) : null,
    createdAt: p.createdAt.toISOString(),
  };
}

export type HydratedComment = {
  id: string;
  author: PublicUser;
  body: string;
  parentId: string | null;
  likeCount: number;
  createdAt: string;
  replies: HydratedComment[];
};

export function hydrateComment(c: CommentDoc, authors: Map<string, UserDoc>): HydratedComment {
  const author = authors.get(c.authorId.toString());
  return {
    id: c._id.toString(),
    author: author
      ? publicUser(author)
      : { id: c.authorId.toString(), username: "unknown", displayName: "", bio: "", link: "", avatarHue: 210, isPrivate: false, followerCount: 0, followingCount: 0, postCount: 0 },
    body: c.body,
    parentId: c.parentId ? c.parentId.toString() : null,
    likeCount: c.likeCount,
    createdAt: c.createdAt.toISOString(),
    replies: [],
  };
}

export type HydratedStory = {
  id: string;
  author: PublicUser;
  scene: string;
  filter: string;
  caption: string;
  audience: string;
  seenByMe: boolean;
  createdAt: string;
  expiresAt: string;
};

export function hydrateStory(
  s: StoryDoc,
  authors: Map<string, UserDoc>,
  seenIds: Set<string>,
): HydratedStory {
  const author = authors.get(s.authorId.toString());
  return {
    id: s._id.toString(),
    author: author
      ? publicUser(author)
      : { id: s.authorId.toString(), username: "unknown", displayName: "", bio: "", link: "", avatarHue: 210, isPrivate: false, followerCount: 0, followingCount: 0, postCount: 0 },
    scene: s.scene,
    filter: s.filter,
    caption: s.caption,
    audience: s.audience,
    seenByMe: seenIds.has(s._id.toString()),
    createdAt: s.createdAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
  };
}

export type HydratedNotification = {
  id: string;
  actor: PublicUser;
  type: string;
  postId: string | null;
  preview: string;
  read: boolean;
  createdAt: string;
};

export function hydrateNotification(
  n: NotificationDoc,
  actors: Map<string, UserDoc>,
): HydratedNotification {
  const actor = actors.get(n.actorId.toString());
  return {
    id: n._id.toString(),
    actor: actor
      ? publicUser(actor)
      : { id: n.actorId.toString(), username: "unknown", displayName: "", bio: "", link: "", avatarHue: 210, isPrivate: false, followerCount: 0, followingCount: 0, postCount: 0 },
    type: n.type,
    postId: n.postId ? n.postId.toString() : null,
    preview: n.preview,
    read: n.read,
    createdAt: n.createdAt.toISOString(),
  };
}

export type HydratedConversation = {
  id: string;
  other: PublicUser;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastMessageByMe: boolean;
  unreadCount: number;
};

export function hydrateConversation(
  c: ConversationDoc,
  users: Map<string, UserDoc>,
  meId: string,
  unreadByConv: Map<string, number>,
): HydratedConversation {
  const otherId = c.participants.map((p: Types.ObjectId) => p.toString()).find((id) => id !== meId) ?? meId;
  const other = users.get(otherId);
  return {
    id: c._id.toString(),
    other: other
      ? publicUser(other)
      : { id: otherId, username: "unknown", displayName: "", bio: "", link: "", avatarHue: 210, isPrivate: false, followerCount: 0, followingCount: 0, postCount: 0 },
    lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
    lastMessagePreview: c.lastMessagePreview,
    lastMessageByMe: c.lastMessageBy ? c.lastMessageBy.toString() === meId : false,
    unreadCount: unreadByConv.get(c._id.toString()) ?? 0,
  };
}

export type HydratedMessage = {
  id: string;
  senderId: string;
  body: string;
  readByMe: boolean;
  createdAt: string;
};

export function hydrateMessage(m: MessageDoc, meId: string): HydratedMessage {
  return {
    id: m._id.toString(),
    senderId: m.senderId.toString(),
    body: m.body,
    readByMe: m.readBy.map((r: Types.ObjectId) => r.toString()).includes(meId),
    createdAt: m.createdAt.toISOString(),
  };
}
