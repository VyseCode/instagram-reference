import { Schema, model, models, type InferSchemaType, type Model, type Types } from "mongoose";

/** Mongoose 9 `InferSchemaType` omits `_id`; every doc type carries it explicitly. */
export type WithId<T> = T & { _id: Types.ObjectId };

export const FILTERS = [
  "original",
  "vivid",
  "mono",
  "warm",
  "cool",
  "fade",
  "noir",
  "golden",
] as const;
export type FilterName = (typeof FILTERS)[number];

export const SCENES = [
  "sunset-bay",
  "neon-district",
  "forest-mist",
  "desert-dune",
  "ocean-depth",
  "city-lights",
  "lavender-field",
  "arctic-aurora",
  "canyon-glow",
  "rose-garden",
] as const;
export type SceneName = (typeof SCENES)[number];

export const POST_TYPES = ["photo", "carousel", "collage", "reel"] as const;
export type PostType = (typeof POST_TYPES)[number];

export const NOTIFICATION_TYPES = [
  "like",
  "comment",
  "follow",
  "follow_request",
  "mention",
  "remix",
  "story_reply",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/* ---------------------------------- User ---------------------------------- */

const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 30 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    displayName: { type: String, default: "", trim: true, maxlength: 60 },
    bio: { type: String, default: "", trim: true, maxlength: 150 },
    link: { type: String, default: "", trim: true, maxlength: 120 },
    avatarHue: { type: Number, default: 210, min: 0, max: 360 },
    isPrivate: { type: Boolean, default: false },
    closeFriends: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    notifPrefs: {
      likes: { type: Boolean, default: true },
      comments: { type: Boolean, default: true },
      follows: { type: Boolean, default: true },
      mentions: { type: Boolean, default: true },
    },
    followerCount: { type: Number, default: 0, min: 0 },
    followingCount: { type: Number, default: 0, min: 0 },
    postCount: { type: Number, default: 0, min: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
export type UserDoc = WithId<InferSchemaType<typeof userSchema>>;
export const User = (models.User as Model<UserDoc> | undefined) ?? model<UserDoc>("User", userSchema);

/* ---------------------------------- Post ---------------------------------- */

const slideSchema = new Schema(
  { scene: { type: String, required: true, enum: SCENES } },
  { _id: false },
);

const postSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, required: true, enum: POST_TYPES, default: "photo" },
    slides: { type: [slideSchema], default: [] },
    filter: { type: String, required: true, enum: FILTERS, default: "original" },
    caption: { type: String, default: "", trim: true, maxlength: 2200 },
    altText: { type: String, default: "", trim: true, maxlength: 220 },
    location: { type: String, default: "", trim: true, maxlength: 60 },
    hashtags: { type: [String], default: [] },
    mentions: { type: [String], default: [] },
    likeCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },
    shareCount: { type: Number, default: 0, min: 0 },
    remixOf: { type: Schema.Types.ObjectId, ref: "Post", default: null },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
postSchema.index({ authorId: 1, createdAt: -1, _id: -1 });
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ type: 1, createdAt: -1, _id: -1 });
postSchema.index({ hashtags: 1, createdAt: -1 });

export type PostDoc = WithId<InferSchemaType<typeof postSchema>>;
export const Post = (models.Post as Model<PostDoc> | undefined) ?? model<PostDoc>("Post", postSchema);

/* ---------------------------------- Like ---------------------------------- */

const likeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
  },
  { timestamps: true, strict: true },
);
likeSchema.index({ userId: 1, postId: 1 }, { unique: true });
likeSchema.index({ postId: 1, createdAt: -1 });
likeSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export type LikeDoc = WithId<InferSchemaType<typeof likeSchema>>;
export const Like = (models.Like as Model<LikeDoc> | undefined) ?? model<LikeDoc>("Like", likeSchema);

/* -------------------------------- Comment --------------------------------- */

const commentSchema = new Schema(
  {
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    parentId: { type: Schema.Types.ObjectId, ref: "Comment", default: null },
    likeCount: { type: Number, default: 0, min: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
commentSchema.index({ postId: 1, parentId: 1, createdAt: 1, _id: 1 });
commentSchema.index({ postId: 1, createdAt: -1, _id: -1 });
commentSchema.index({ authorId: 1, createdAt: -1 });

export type CommentDoc = WithId<InferSchemaType<typeof commentSchema>>;
export const Comment =
  (models.Comment as Model<CommentDoc> | undefined) ?? model<CommentDoc>("Comment", commentSchema);

/* ---------------------------------- Save ---------------------------------- */

const saveSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    // null = uncategorized (default Saved view). A post is saved once per
    // user and filed in at most one collection.
    collectionId: { type: Schema.Types.ObjectId, ref: "Collection", default: null },
  },
  { timestamps: true, strict: true },
);
saveSchema.index({ userId: 1, postId: 1 }, { unique: true });
saveSchema.index({ userId: 1, createdAt: -1, _id: -1 });
saveSchema.index({ userId: 1, collectionId: 1, createdAt: -1, _id: -1 });

export type SaveDoc = WithId<InferSchemaType<typeof saveSchema>>;
export const Save = (models.Save as Model<SaveDoc> | undefined) ?? model<SaveDoc>("Save", saveSchema);

/* ------------------------------- Collection ------------------------------- */

const collectionSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 40 },
    isShared: { type: Boolean, default: false },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
collectionSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });

export type CollectionDoc = WithId<InferSchemaType<typeof collectionSchema>>;
export const Collection =
  (models.Collection as Model<CollectionDoc> | undefined) ?? model<CollectionDoc>("Collection", collectionSchema);

/* --------------------------------- Follow --------------------------------- */

export const FOLLOW_STATUSES = ["pending", "accepted"] as const;
export type FollowStatus = (typeof FOLLOW_STATUSES)[number];

const followSchema = new Schema(
  {
    followerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    followeeId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // "pending" = follow request awaiting a private account owner's decision;
    // only "accepted" rows confer visibility (posts/stories/feed) and counts.
    status: { type: String, required: true, enum: FOLLOW_STATUSES, default: "accepted" },
  },
  { timestamps: true, strict: true },
);
followSchema.index({ followerId: 1, followeeId: 1 }, { unique: true });
followSchema.index({ followeeId: 1, status: 1, createdAt: -1, _id: -1 });
followSchema.index({ followerId: 1, status: 1, createdAt: -1, _id: -1 });

export type FollowDoc = WithId<InferSchemaType<typeof followSchema>>;
export const Follow =
  (models.Follow as Model<FollowDoc> | undefined) ?? model<FollowDoc>("Follow", followSchema);

/* ---------------------------------- Story --------------------------------- */

const storySchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    scene: { type: String, required: true, enum: SCENES },
    filter: { type: String, required: true, enum: FILTERS, default: "original" },
    caption: { type: String, default: "", trim: true, maxlength: 120 },
    audience: { type: String, required: true, enum: ["everyone", "close"], default: "everyone" },
    expiresAt: { type: Date, required: true },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
storySchema.index({ authorId: 1, createdAt: -1, _id: -1 });
storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type StoryDoc = WithId<InferSchemaType<typeof storySchema>>;
export const Story = (models.Story as Model<StoryDoc> | undefined) ?? model<StoryDoc>("Story", storySchema);

/* -------------------------------- StoryView -------------------------------- */

const storyViewSchema = new Schema(
  {
    storyId: { type: Schema.Types.ObjectId, ref: "Story", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, strict: true },
);
storyViewSchema.index({ storyId: 1, userId: 1 }, { unique: true });
storyViewSchema.index({ userId: 1, storyId: 1 });

export type StoryViewDoc = WithId<InferSchemaType<typeof storyViewSchema>>;
export const StoryView =
  (models.StoryView as Model<StoryViewDoc> | undefined) ??
  model<StoryViewDoc>("StoryView", storyViewSchema);

/* ------------------------------ Notification ------------------------------ */

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, required: true, enum: NOTIFICATION_TYPES },
    postId: { type: Schema.Types.ObjectId, ref: "Post", default: null },
    commentId: { type: Schema.Types.ObjectId, ref: "Comment", default: null },
    preview: { type: String, default: "", maxlength: 200 },
    read: { type: Boolean, default: false },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
notificationSchema.index({ userId: 1, read: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export type NotificationDoc = WithId<InferSchemaType<typeof notificationSchema>>;
export const Notification =
  (models.Notification as Model<NotificationDoc> | undefined) ??
  model<NotificationDoc>("Notification", notificationSchema);

/* ------------------------------ Conversation ------------------------------ */

const conversationSchema = new Schema(
  {
    participants: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      required: true,
      validate: (v: unknown[]) => Array.isArray(v) && v.length === 2,
    },
    lastMessageAt: { type: Date, default: null },
    lastMessagePreview: { type: String, default: "", maxlength: 200 },
    lastMessageBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
conversationSchema.index({ participants: 1, lastMessageAt: -1 });

export type ConversationDoc = WithId<InferSchemaType<typeof conversationSchema>>;
export const Conversation =
  (models.Conversation as Model<ConversationDoc> | undefined) ??
  model<ConversationDoc>("Conversation", conversationSchema);

/* --------------------------------- Message -------------------------------- */

const messageSchema = new Schema(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: "Conversation", required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 1000 },
    readBy: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);
messageSchema.index({ conversationId: 1, createdAt: 1, _id: 1 });

export type MessageDoc = WithId<InferSchemaType<typeof messageSchema>>;
export const Message =
  (models.Message as Model<MessageDoc> | undefined) ?? model<MessageDoc>("Message", messageSchema);
