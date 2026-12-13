import { connectDB } from "@/lib/db";
import { Post, User } from "@/lib/models";

export type Insights = {
  totals: { posts: number; likes: number; comments: number; shares: number; followers: number; following: number };
  byHour: { hour: number; likes: number; posts: number }[];
  bestHour: number | null;
  topPosts: { id: string; likeCount: number; commentCount: number; createdAt: string }[];
};

/** Creative enhancement: activity insights computed from the user's own posts. */
export async function getInsights(meId: string): Promise<Insights> {
  await connectDB();
  const [user, posts] = await Promise.all([
    User.findById(meId).select("followerCount followingCount postCount").lean(),
    Post.find({ authorId: meId }).select("likeCount commentCount shareCount createdAt").lean(),
  ]);

  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, likes: 0, posts: 0 }));
  let totalLikes = 0;
  let totalComments = 0;
  let totalShares = 0;
  for (const p of posts) {
    const hour = p.createdAt.getHours();
    byHour[hour].likes += p.likeCount;
    byHour[hour].posts += 1;
    totalLikes += p.likeCount;
    totalComments += p.commentCount;
    totalShares += p.shareCount;
  }

  let bestHour: number | null = null;
  let bestLikes = -1;
  for (const row of byHour) {
    if (row.likes > bestLikes) {
      bestLikes = row.likes;
      bestHour = row.hour;
    }
  }
  if (posts.length === 0) bestHour = null;

  const topPosts = [...posts]
    .sort((a, b) => b.likeCount - a.likeCount)
    .slice(0, 5)
    .map((p) => ({
      id: p._id.toString(),
      likeCount: p.likeCount,
      commentCount: p.commentCount,
      createdAt: p.createdAt.toISOString(),
    }));

  return {
    totals: {
      posts: user?.postCount ?? posts.length,
      likes: totalLikes,
      comments: totalComments,
      shares: totalShares,
      followers: user?.followerCount ?? 0,
      following: user?.followingCount ?? 0,
    },
    byHour,
    bestHour,
    topPosts,
  };
}
