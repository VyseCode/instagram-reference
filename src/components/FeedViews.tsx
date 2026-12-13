"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, formatCount, timeAgo } from "@/components/api";
import type { MeUser, Post, StoryGroup } from "@/components/types";
import { Avatar, EmptyState, ErrorState, IconButton, useToast } from "@/components/ui/primitives";
import { FilteredScene } from "@/components/MediaCard";
import { PostCard } from "@/components/PostCard";
import { CommentIcon, HeartIcon, PlayIcon } from "@/components/icons";

export function FeedView({
  me,
  onOpenProfile,
  onOpenPost,
  onOpenStory,
  refreshKey,
}: {
  me: MeUser;
  onOpenProfile: (u: string) => void;
  onOpenPost: (p: Post) => void;
  onOpenStory: (groupIdx: number) => void;
  refreshKey: number;
}) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storyGroups, setStoryGroups] = useState<StoryGroup[]>([]);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadPage = useCallback(async (cur: string | null, append: boolean) => {
    try {
      const qs = cur ? `?cursor=${encodeURIComponent(cur)}&limit=10` : "?limit=10";
      const res = await api<{ posts: Post[]; nextCursor: string | null }>(`/api/feed${qs}`);
      setPosts((prev) => (append ? [...prev, ...res.posts] : res.posts));
      setCursor(res.nextCursor);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load feed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setLoading(true);
      void loadPage(null, false);
    }, 0);
    void api<{ groups: StoryGroup[] }>("/api/stories")
      .then((r) => setStoryGroups(r.groups))
      .catch(() => setStoryGroups([]));
    return () => window.clearTimeout(t);
  }, [loadPage, refreshKey]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && cursor && !loading) void loadPage(cursor, true);
      },
      { rootMargin: "400px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [cursor, loading, loadPage]);

  function handleChanged(updated: Post) {
    if (!updated.id) {
      setPosts((prev) => prev.filter((p) => p.id !== ""));
      return;
    }
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
  }

  return (
    <div className="mx-auto w-full max-w-[630px] px-4">
      {/* Stories rail */}
      <div className="prism-no-scrollbar flex gap-4 overflow-x-auto py-4" aria-label="Stories">
        <button type="button" onClick={() => onOpenStory(-1)} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
          <span className="relative">
            <Avatar user={me} size={60} />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[var(--accent)] text-sm font-bold leading-none text-white">
              +
            </span>
          </span>
          <span className="w-full truncate text-center text-xs text-[var(--text-secondary)]">Your story</span>
        </button>
        {storyGroups.map((g, i) => (
          <button
            key={g.author.id}
            type="button"
            onClick={() => onOpenStory(i)}
            className="flex w-[72px] shrink-0 flex-col items-center gap-1.5"
            aria-label={`View ${g.author.username}'s story`}
          >
            <Avatar user={g.author} size={60} ring={!g.hasUnseen && !g.isCloseFriends ? false : g.hasUnseen} ringSeen={!g.hasUnseen} ringClose={g.isCloseFriends} />
            <span className="w-full truncate text-center text-xs text-[var(--text-secondary)]">{g.author.username}</span>
          </button>
        ))}
      </div>

      {loading && posts.length === 0 ? (
        <div className="flex flex-col gap-6 py-4" aria-label="Loading feed">
          {[0, 1].map((i) => (
            <div key={i}>
              <div className="flex items-center gap-3 py-3">
                <div className="prism-skeleton h-9 w-9 rounded-full" />
                <div className="prism-skeleton h-3 w-32 rounded" />
              </div>
              <div className="prism-skeleton aspect-square w-full rounded-lg" />
              <div className="prism-skeleton mt-3 h-3 w-1/3 rounded" />
            </div>
          ))}
        </div>
      ) : error && posts.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadPage(null, false)} />
      ) : posts.length === 0 ? (
        <EmptyState
          title="No posts yet"
          body="When you follow people, their posts will show up here. Explore to find accounts to follow."
        />
      ) : (
        <div className="flex flex-col">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} me={me} onOpenProfile={onOpenProfile} onOpenPost={onOpenPost} onChanged={handleChanged} />
          ))}
          <div ref={sentinel} className="h-4" />
          {cursor ? <p className="py-6 text-center text-sm text-[var(--text-muted)]">Loading more…</p> : null}
          {!cursor && posts.length > 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">You are all caught up</p>
          ) : null}
        </div>
      )}
    </div>
  );
}

/* --------------------------------- Explore -------------------------------- */

export function ExploreView({
  onOpenPost,
  onSearchTag,
}: {
  onOpenPost: (p: Post) => void;
  onSearchTag: (tag: string) => void;
}) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const loadPage = useCallback(async (cur: string | null, append: boolean) => {
    try {
      const qs = cur ? `?cursor=${encodeURIComponent(cur)}&limit=24` : "?limit=24";
      const res = await api<{ posts: Post[]; nextCursor: string | null; trendingTags: { tag: string; count: number }[] }>(`/api/explore${qs}`);
      setPosts((prev) => (append ? [...prev, ...res.posts] : res.posts));
      setCursor(res.nextCursor);
      if (!append) setTags(res.trendingTags);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load explore.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPage(null, false), 0);
    return () => window.clearTimeout(t);
  }, [loadPage]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && cursor && !loading) void loadPage(cursor, true);
      },
      { rootMargin: "400px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [cursor, loading, loadPage]);

  return (
    <div className="mx-auto w-full max-w-[935px] px-4 py-6">
      {tags.length > 0 ? (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">Trending</span>
          {tags.map((t) => (
            <button
              key={t.tag}
              type="button"
              onClick={() => onSearchTag(t.tag)}
              className="rounded-full bg-[var(--bg-active)] px-3 py-1.5 text-[13px] font-medium hover:bg-[var(--border-subtle)]"
            >
              #{t.tag} <span className="text-[var(--text-muted)]">{formatCount(t.count)}</span>
            </button>
          ))}
        </div>
      ) : null}

      {loading && posts.length === 0 ? (
        <div className="grid grid-cols-3 gap-1" aria-label="Loading explore">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="prism-skeleton aspect-square" />
          ))}
        </div>
      ) : error && posts.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadPage(null, false)} />
      ) : posts.length === 0 ? (
        <EmptyState title="Nothing to explore yet" body="Posts from the Prism community will appear here." />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1">
            {posts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenPost(p)}
                className="group relative aspect-square overflow-hidden bg-[var(--bg-input)]"
                aria-label={`Post by ${p.author.username}, ${p.likeCount} likes`}
              >
                <FilteredScene scene={p.slides[0]?.scene ?? "sunset-bay"} filter={p.filter} className="h-full w-full transition-transform group-hover:scale-[1.03]" />
                {p.type === "carousel" || p.type === "collage" ? (
                  <span className="absolute right-2 top-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {p.type === "collage" ? "COLLAGE" : `${p.slides.length} slides`}
                  </span>
                ) : null}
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
          <div ref={sentinel} className="h-4" />
        </>
      )}
    </div>
  );
}

/* ---------------------------------- Reels --------------------------------- */

export function ReelsView({ me, onOpenProfile }: { me: MeUser; onOpenProfile: (u: string) => void }) {
  const { toast } = useToast();
  const [posts, setPosts] = useState<Post[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const sentinel = useRef<HTMLDivElement>(null);

  const loadPage = useCallback(async (cur: string | null, append: boolean) => {
    try {
      const qs = cur ? `?cursor=${encodeURIComponent(cur)}&limit=8` : "?limit=8";
      const res = await api<{ posts: Post[]; nextCursor: string | null }>(`/api/reels${qs}`);
      setPosts((prev) => (append ? [...prev, ...res.posts] : res.posts));
      setCursor(res.nextCursor);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPage(null, false), 0);
    return () => window.clearTimeout(t);
  }, [loadPage]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && cursor && !loading) void loadPage(cursor, true);
      },
      { rootMargin: "400px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [cursor, loading, loadPage]);

  async function toggleLike(post: Post) {
    const wasLiked = likedIds.has(post.id);
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(post.id);
      else next.add(post.id);
      return next;
    });
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, likedByMe: !wasLiked, likeCount: p.likeCount + (wasLiked ? -1 : 1) } : p)),
    );
    try {
      await api(`/api/posts/${post.id}/like`, { method: "POST" });
    } catch {
      toast("Could not update like.", "error");
    }
  }

  if (loading && posts.length === 0) {
    return (
      <div className="flex justify-center py-8">
        <div className="prism-skeleton aspect-[9/16] w-full max-w-[380px] rounded-xl" aria-label="Loading reels" />
      </div>
    );
  }
  if (error && posts.length === 0) return <ErrorState message={error} onRetry={() => void loadPage(null, false)} />;
  if (posts.length === 0) {
    return <EmptyState title="No reels yet" body="Short simulated clips from the community will appear here. Create one from the + button." />;
  }

  return (
    <div className="flex flex-col items-center gap-6 py-6">
      {posts.map((p) => {
        const liked = likedIds.has(p.id) || p.likedByMe;
        return (
          <article key={p.id} className="relative w-full max-w-[380px]" aria-label={`Reel by ${p.author.username}`}>
            <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-black">
              <div className="prism-reel-pan h-full w-full">
                <FilteredScene scene={p.slides[0]?.scene ?? "neon-district"} filter={p.filter} className="h-full w-full" />
              </div>
              <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1 text-xs font-semibold text-white">
                <PlayIcon size={12} /> Reel
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-14">
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => onOpenProfile(p.author.username)} aria-label={`View ${p.author.username}'s profile`}>
                    <Avatar user={p.author} size={32} />
                  </button>
                  <button type="button" onClick={() => onOpenProfile(p.author.username)} className="text-sm font-semibold text-white hover:opacity-80">
                    {p.author.username}
                  </button>
                  <span className="text-xs text-white/70">{timeAgo(p.createdAt)}</span>
                </div>
                {p.caption ? <p className="mt-2 line-clamp-2 text-sm text-white">{p.caption}</p> : null}
                {p.location ? <p className="mt-1 text-xs text-white/70">{p.location}</p> : null}
              </div>
            </div>
            <div className="absolute -right-14 bottom-4 hidden flex-col items-center gap-4 sm:flex">
              <div className="flex flex-col items-center gap-1">
                <IconButton label={liked ? "Unlike reel" : "Like reel"} onClick={() => void toggleLike(p)} className={`bg-[var(--bg-hover)] ${liked ? "text-[var(--danger)]" : ""}`}>
                  <HeartIcon size={26} filled={liked} />
                </IconButton>
                <span className="text-xs font-semibold">{formatCount(p.likeCount + (liked && !p.likedByMe ? 1 : 0))}</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <IconButton label="Comments" className="bg-[var(--bg-hover)]" onClick={() => toast(`${formatCount(p.commentCount)} comments (simulated)`)}>
                  <CommentIcon size={26} />
                </IconButton>
                <span className="text-xs font-semibold">{formatCount(p.commentCount)}</span>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-4 sm:hidden">
              <button type="button" onClick={() => void toggleLike(p)} className={`flex items-center gap-1.5 text-sm font-semibold ${liked ? "text-[var(--danger)]" : ""}`}>
                <HeartIcon size={22} filled={liked} /> {formatCount(p.likeCount)}
              </button>
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <CommentIcon size={22} /> {formatCount(p.commentCount)}
              </span>
            </div>
          </article>
        );
      })}
      <div ref={sentinel} className="h-4" />
      {cursor ? <p className="text-sm text-[var(--text-muted)]">Loading more reels…</p> : null}
      <p className="sr-only">Signed in as {me.username}</p>
    </div>
  );
}

/* --------------------------------- Profile -------------------------------- */
