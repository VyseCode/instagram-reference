"use client";

import { useCallback, useEffect, useState } from "react";
import { api, formatCount } from "@/components/api";
import type { MeUser, Post, PublicUser } from "@/components/types";
import { Avatar, Button, EmptyState, ErrorState, useToast } from "@/components/ui/primitives";
import { FilteredScene } from "@/components/MediaCard";
import { BookmarkIcon, CommentIcon, GridIcon, HeartIcon, LockIcon } from "@/components/icons";

export function ProfileView({
  username,
  me,
  onOpenPost,
  onOpenFollowList,
  onMessage,
  onEditProfile,
}: {
  username: string;
  me: MeUser;
  onOpenPost: (p: Post) => void;
  onOpenFollowList: (username: string, kind: "followers" | "following") => void;
  onMessage: (user: PublicUser) => void;
  onEditProfile: () => void;
}) {
  const { toast } = useToast();
  const [profile, setProfile] = useState<{ user: PublicUser; isMe: boolean; isFollowing: boolean; requested?: boolean } | null>(null);
  const [tab, setTab] = useState<"posts" | "saved" | "liked">("posts");
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [requested, setRequested] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);

  const loadProfile = useCallback(async () => {
    try {
      const res = await api<{ user: PublicUser; isMe: boolean; isFollowing: boolean; requested?: boolean }>(`/api/users/${username}`);
      setProfile(res);
      setFollowing(res.isFollowing);
      setRequested(Boolean(res.requested));
      setFollowerCount(res.user.followerCount);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load profile.");
    }
  }, [username]);

  const loadPosts = useCallback(async () => {
    try {
      const res = await api<{ posts: Post[] }>(`/api/users/${username}/posts?tab=${tab}&limit=24`);
      setPosts(res.posts);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [username, tab]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setLoading(true);
      void loadProfile();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadProfile]);

  useEffect(() => {
    if (!profile) return;
    const t = window.setTimeout(() => void loadPosts(), 0);
    return () => window.clearTimeout(t);
  }, [profile, loadPosts]);

  async function toggleFollow() {
    if (!profile) return;
    const prevFollowing = following;
    const prevRequested = requested;
    const prevCount = followerCount;
    // Optimistic: private accounts go to "Requested" (no count change);
    // public accounts toggle Following with the count.
    if (profile.user.isPrivate && !following) {
      setRequested(!requested);
    } else {
      setFollowing(!following);
      setFollowerCount(followerCount + (following ? -1 : 1));
    }
    try {
      const res = await api<{ following: boolean; requested?: boolean; followerCount: number }>(`/api/users/${username}/follow`, { method: "POST" });
      setFollowing(res.following);
      setRequested(Boolean(res.requested));
      setFollowerCount(res.followerCount);
      toast(
        res.following
          ? `Following ${username}`
          : res.requested
            ? `Follow request sent to ${username}`
            : prevRequested
              ? `Follow request cancelled`
              : `Unfollowed ${username}`,
      );
      if (res.requested || prevRequested) void loadPosts();
    } catch (err) {
      setFollowing(prevFollowing);
      setRequested(prevRequested);
      setFollowerCount(prevCount);
      toast(err instanceof Error ? err.message : "Could not update follow.", "error");
    }
  }

  if (error) return <ErrorState message={error} onRetry={() => void loadProfile()} />;
  if (!profile) {
    return (
      <div className="mx-auto max-w-[935px] px-4 py-10" aria-label="Loading profile">
        <div className="flex items-center gap-10">
          <div className="prism-skeleton h-[150px] w-[150px] rounded-full" />
          <div className="flex-1">
            <div className="prism-skeleton h-5 w-40 rounded" />
            <div className="prism-skeleton mt-4 h-4 w-64 rounded" />
          </div>
        </div>
      </div>
    );
  }

  const user = profile.user;
  const isMe = profile.isMe;

  return (
    <div className="mx-auto w-full max-w-[935px] px-4 pb-10">
      <header className="flex flex-col gap-6 py-8 sm:flex-row sm:items-center sm:gap-20">
        <Avatar user={user} size={150} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-normal">{user.username}</h1>
            {isMe ? (
              <>
                <Button variant="secondary" size="sm" onClick={onEditProfile}>
                  Edit profile
                </Button>
                <Button variant="secondary" size="sm" onClick={onEditProfile}>
                  View archive
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant={following || requested ? "secondary" : "primary"} onClick={() => void toggleFollow()}>
                  {following ? "Following" : requested ? "Requested" : user.isPrivate ? "Request" : "Follow"}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => onMessage(user)}>
                  Message
                </Button>
              </>
            )}
          </div>
          <div className="mt-5 flex gap-10 text-sm">
            <span>
              <strong className="font-semibold">{formatCount(user.postCount)}</strong> posts
            </span>
            <button type="button" onClick={() => onOpenFollowList(user.username, "followers")} className="hover:opacity-70">
              <strong className="font-semibold">{formatCount(followerCount)}</strong> followers
            </button>
            <button type="button" onClick={() => onOpenFollowList(user.username, "following")} className="hover:opacity-70">
              <strong className="font-semibold">{formatCount(user.followingCount)}</strong> following
            </button>
          </div>
          <div className="mt-4 text-sm">
            {user.displayName ? <p className="font-semibold">{user.displayName}</p> : null}
            {user.bio ? <p className="whitespace-pre-line">{user.bio}</p> : null}
            {user.link ? (
              <span className="font-semibold text-[var(--accent)]">{user.link}</span>
            ) : null}
            {user.isPrivate ? (
              <p className="mt-1 flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <LockIcon size={12} /> Private account
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="border-t border-[var(--border-subtle)]">
        <div className="flex justify-center gap-12" role="tablist" aria-label="Profile tabs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "posts"}
            onClick={() => setTab("posts")}
            className={`-mt-px flex items-center gap-1.5 border-t py-3 text-xs font-semibold uppercase tracking-wide ${tab === "posts" ? "border-[var(--text-primary)] text-[var(--text-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
          >
            <GridIcon size={14} /> Posts
          </button>
          {isMe ? (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "saved"}
                onClick={() => setTab("saved")}
                className={`-mt-px flex items-center gap-1.5 border-t py-3 text-xs font-semibold uppercase tracking-wide ${tab === "saved" ? "border-[var(--text-primary)] text-[var(--text-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
              >
                <BookmarkIcon size={14} /> Saved
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "liked"}
                onClick={() => setTab("liked")}
                className={`-mt-px flex items-center gap-1.5 border-t py-3 text-xs font-semibold uppercase tracking-wide ${tab === "liked" ? "border-[var(--text-primary)] text-[var(--text-primary)]" : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
              >
                <HeartIcon size={14} /> Liked
              </button>
            </>
          ) : null}
        </div>

        {loading ? (
          <div className="grid grid-cols-3 gap-1 pt-2" aria-label="Loading posts">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="prism-skeleton aspect-square" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          user.isPrivate && !isMe && !following ? (
            <EmptyState
              title="This account is private"
              body={
                requested
                  ? "Follow request sent. You'll see their posts once they accept."
                  : "Follow this account to see their posts and stories."
              }
            />
          ) : (
            <EmptyState
              title={tab === "saved" ? "No saved posts yet" : tab === "liked" ? "No liked posts yet" : "No posts yet"}
              body={
                tab === "saved"
                  ? "Save photos and reels to see them here."
                  : tab === "liked"
                    ? "Posts you like will show up here."
                    : isMe
                      ? "Share your first photo or reel to get started."
                      : "This account hasn't posted yet."
              }
            />
          )
        ) : (
          <div className="grid grid-cols-3 gap-1 pt-2">
            {posts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenPost(p)}
                className="group relative aspect-square overflow-hidden bg-[var(--bg-input)]"
                aria-label={`Post by ${p.author.username}`}
              >
                <FilteredScene scene={p.slides[0]?.scene ?? "sunset-bay"} filter={p.filter} className="h-full w-full transition-transform group-hover:scale-[1.03]" />
                <span className="absolute inset-0 flex items-center justify-center gap-4 bg-black/40 text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="flex items-center gap-1.5">
                    <HeartIcon size={18} filled /> {formatCount(p.likeCount)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CommentIcon size={18} /> {formatCount(p.commentCount)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="sr-only">Viewing {username} as {me.username}</p>
    </div>
  );
}

/* ---------------------------------- Search -------------------------------- */
