"use client";

import { useState } from "react";
import { api, formatCount, timeAgo } from "@/components/api";
import type { Post } from "@/components/types";
import { Avatar, IconButton, useToast } from "@/components/ui/primitives";
import { SaveMenu } from "@/components/SaveMenu";
import { FilteredScene } from "@/components/MediaCard";
import {
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CommentIcon,
  HeartIcon,
  MoreIcon,
  PinIcon,
  ShareIcon,
} from "@/components/icons";

export function CaptionText({ caption, onOpenProfile }: { caption: string; onOpenProfile: (u: string) => void }) {
  const parts = caption.split(/(\s+)/);
  return (
    <span>
      {parts.map((part, i) => {
        if (/^#[^\s#]+$/.test(part)) {
          return (
            <span key={i} className="font-medium text-[var(--text-primary)]">
              {part}{" "}
            </span>
          );
        }
        if (/^@[a-zA-Z0-9._]+$/.test(part)) {
          return (
            <button
              key={i}
              type="button"
              className="font-medium text-[var(--text-primary)] hover:opacity-70"
              onClick={() => onOpenProfile(part.slice(1).toLowerCase())}
            >
              {part}{" "}
            </button>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

export function PostMedia({ post, onOpen }: { post: Post; onOpen?: () => void }) {
  const [index, setIndex] = useState(0);
  const slides = post.slides.length ? post.slides : [{ scene: "sunset-bay" }];
  const isCollage = post.type === "collage" && slides.length === 4;

  if (isCollage) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="grid w-full grid-cols-2 gap-0.5 overflow-hidden rounded-lg"
        aria-label={post.altText || "Collage post"}
      >
        {slides.map((s, i) => (
          <FilteredScene key={i} scene={s.scene} filter={post.filter} className="aspect-square w-full" />
        ))}
      </button>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-lg bg-[var(--bg-input)]">
      <button type="button" onClick={onOpen} className="block w-full" aria-label={post.altText || "Post media"}>
        <FilteredScene
          scene={slides[index].scene}
          filter={post.filter}
          className="aspect-square w-full"
          label={post.altText || undefined}
        />
      </button>
      {slides.length > 1 ? (
        <>
          {index > 0 ? (
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => setIndex(index - 1)}
              className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow hover:bg-white"
            >
              <ChevronLeftIcon size={18} />
            </button>
          ) : null}
          {index < slides.length - 1 ? (
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setIndex(index + 1)}
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow hover:bg-white"
            >
              <ChevronRightIcon size={18} />
            </button>
          ) : null}
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {slides.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 w-1.5 rounded-full ${i === index ? "bg-white" : "bg-white/50"}`}
              />
            ))}
          </div>
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-xs font-medium text-white">
            {index + 1}/{slides.length}
          </span>
        </>
      ) : null}
    </div>
  );
}

export function PostCard({
  post,
  me,
  onOpenProfile,
  onOpenPost,
  onChanged,
}: {
  post: Post;
  me: { id: string; username: string };
  onOpenProfile: (username: string) => void;
  onOpenPost: (post: Post) => void;
  onChanged?: (post: Post) => void;
}) {
  const { toast } = useToast();
  const [liked, setLiked] = useState(post.likedByMe);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.savedByMe);
  const [shareCount, setShareCount] = useState(post.shareCount);
  const [menuOpen, setMenuOpen] = useState(false);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const isMine = post.author.id === me.id;

  async function toggleLike() {
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!liked);
    setLikeCount(likeCount + (liked ? -1 : 1));
    try {
      const res = await api<{ liked: boolean; likeCount: number }>(`/api/posts/${post.id}/like`, { method: "POST" });
      setLiked(res.liked);
      setLikeCount(res.likeCount);
      onChanged?.({ ...post, likedByMe: res.liked, likeCount: res.likeCount });
    } catch {
      setLiked(prevLiked);
      setLikeCount(prevCount);
      toast("Could not update like. Try again.", "error");
    }
  }

  async function toggleSave() {
    const prev = saved;
    setSaved(!saved);
    try {
      const res = await api<{ saved: boolean }>(`/api/posts/${post.id}/save`, { method: "POST" });
      setSaved(res.saved);
      onChanged?.({ ...post, savedByMe: res.saved });
      toast(res.saved ? "Saved" : "Removed from saved");
    } catch {
      setSaved(prev);
      toast("Could not update save. Try again.", "error");
    }
  }

  async function share() {
    try {
      const res = await api<{ shareCount: number }>(`/api/posts/${post.id}/share`, { method: "POST" });
      setShareCount(res.shareCount);
      toast("Link copied (simulated share)");
    } catch {
      toast("Could not share. Try again.", "error");
    }
  }

  async function remove() {
    try {
      await api(`/api/posts/${post.id}`, { method: "DELETE" });
      toast("Post deleted");
      onChanged?.({ ...post, id: "" });
    } catch {
      toast("Could not delete post.", "error");
    }
  }

  return (
    <article className="border-b border-[var(--border-subtle)] pb-5" aria-label={`Post by ${post.author.username}`}>
      <header className="flex items-center gap-3 py-3">
        <button type="button" onClick={() => onOpenProfile(post.author.username)} aria-label={`View ${post.author.username}'s profile`}>
          <Avatar user={post.author} size={36} ring />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenProfile(post.author.username)}
              className="truncate text-sm font-semibold hover:text-[var(--text-secondary)]"
            >
              {post.author.username}
            </button>
            <span className="text-[var(--text-muted)]" aria-hidden="true">•</span>
            <span className="text-sm text-[var(--text-secondary)]">{timeAgo(post.createdAt)}</span>
          </div>
          {post.location ? (
            <p className="flex items-center gap-1 truncate text-xs text-[var(--text-secondary)]">
              <PinIcon size={12} /> {post.location}
            </p>
          ) : null}
          {post.remixOf && post.remixAuthor ? (
            <p className="text-xs text-[var(--text-secondary)]">
              Remixed from{" "}
              <button type="button" className="font-semibold hover:opacity-70" onClick={() => onOpenProfile(post.remixAuthor!.username)}>
                @{post.remixAuthor.username}
              </button>
            </p>
          ) : null}
        </div>
        <div className="relative">
          <IconButton label="Post options" onClick={() => setMenuOpen(!menuOpen)}>
            <MoreIcon size={20} />
          </IconButton>
          {menuOpen ? (
            <div className="prism-pop absolute right-0 top-10 z-20 w-52 overflow-hidden rounded-xl bg-white shadow-[var(--shadow-menu)] ring-1 ring-black/5">
              <button
                type="button"
                className="w-full px-4 py-3 text-left text-sm font-semibold text-[var(--danger)] hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  setMenuOpen(false);
                  if (isMine) void remove();
                  else toast("Thanks — we'll review this post (simulated report).");
                }}
              >
                {isMine ? "Delete" : "Report"}
              </button>
              <button
                type="button"
                className="w-full px-4 py-3 text-left text-sm hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenPost(post);
                }}
              >
                Go to post
              </button>
              <button
                type="button"
                className="w-full px-4 py-3 text-left text-sm hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  setMenuOpen(false);
                  void share();
                }}
              >
                Copy link (simulated)
              </button>
              <button
                type="button"
                className="w-full px-4 py-3 text-left text-sm hover:bg-[var(--bg-hover)]"
                onClick={() => {
                  setMenuOpen(false);
                  setSaveMenuOpen(true);
                }}
              >
                Save to…
              </button>
            </div>
          ) : null}
        </div>
      </header>

      <PostMedia post={post} onOpen={() => onOpenPost(post)} />

      <div className="flex items-center gap-1 pt-3">
        <IconButton label={liked ? "Unlike" : "Like"} onClick={() => void toggleLike()} className={liked ? "text-[var(--danger)]" : ""}>
          <span className={liked ? "prism-like-pop inline-block" : "inline-block"}>
            <HeartIcon size={26} filled={liked} />
          </span>
        </IconButton>
        <IconButton label="Comment" onClick={() => onOpenPost(post)}>
          <CommentIcon size={26} />
        </IconButton>
        <IconButton label="Share" onClick={() => void share()}>
          <ShareIcon size={26} />
        </IconButton>
        <span className="ml-1 text-xs text-[var(--text-muted)]">{shareCount > 0 ? `${formatCount(shareCount)} shares` : ""}</span>
        <div className="flex-1" />
        <IconButton label={saved ? "Unsave" : "Save"} onClick={() => void toggleSave()}>
          <BookmarkIcon size={26} filled={saved} />
        </IconButton>
      </div>

      <p className="pt-1 text-sm font-semibold">{formatCount(likeCount)} likes</p>

      {post.caption ? (
        <p className="pt-1 text-sm leading-snug">
          <button type="button" className="mr-1.5 font-semibold hover:opacity-70" onClick={() => onOpenProfile(post.author.username)}>
            {post.author.username}
          </button>
          <CaptionText caption={post.caption} onOpenProfile={onOpenProfile} />
        </p>
      ) : null}

      {post.commentCount > 0 ? (
        <button type="button" onClick={() => onOpenPost(post)} className="pt-1 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          View all {formatCount(post.commentCount)} comments
        </button>
      ) : null}

      {post.altText ? (
        <p className="pt-1 text-xs text-[var(--text-muted)]">Alt text: {post.altText}</p>
      ) : null}

      <SaveMenu
        postId={post.id}
        open={saveMenuOpen}
        onClose={() => setSaveMenuOpen(false)}
        onSaved={() => {
          setSaved(true);
          onChanged?.({ ...post, savedByMe: true });
        }}
      />
    </article>
  );
}
