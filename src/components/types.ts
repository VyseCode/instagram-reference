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

export type MeUser = PublicUser & {
  email: string;
  closeFriends: string[];
  notifPrefs: { likes: boolean; comments: boolean; follows: boolean; mentions: boolean };
};

export type Post = {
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

export type Comment = {
  id: string;
  author: PublicUser;
  body: string;
  parentId: string | null;
  likeCount: number;
  createdAt: string;
  replies: Comment[];
};

export type Story = {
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

export type StoryGroup = {
  author: PublicUser;
  stories: Story[];
  hasUnseen: boolean;
  isCloseFriends: boolean;
};

export type Notification = {
  id: string;
  actor: PublicUser;
  type: string;
  postId: string | null;
  preview: string;
  read: boolean;
  createdAt: string;
};

export type Conversation = {
  id: string;
  other: PublicUser;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  lastMessageByMe: boolean;
  unreadCount: number;
};

export type Message = {
  id: string;
  senderId: string;
  body: string;
  readByMe: boolean;
  createdAt: string;
};

export type Suggestion = { user: PublicUser; reason: string };

export type FollowRequest = { user: PublicUser; requestedAt: string };

export type Collection = {
  id: string;
  title: string;
  isShared: boolean;
  owner: PublicUser;
  postCount: number;
  covers: Post[];
  createdAt: string;
};

export type Insights = {
  totals: { posts: number; likes: number; comments: number; shares: number; followers: number; following: number };
  byHour: { hour: number; likes: number; posts: number }[];
  bestHour: number | null;
  topPosts: { id: string; likeCount: number; commentCount: number; createdAt: string }[];
};
