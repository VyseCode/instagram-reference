"use client";

import { useCallback, useEffect, useState } from "react";
import { api, timeAgo } from "@/components/api";
import type { Comment, Post } from "@/components/types";
import { Avatar, Button, IconButton, Modal, useToast } from "@/components/ui/primitives";
import { PostMedia, CaptionText } from "@/components/PostCard";
import { CloseIcon, HeartIcon } from "@/components/icons";

export function PostDetail({
  post,
  me,
  onClose,
  onOpenProfile,
  onCommentAdded,
}: {
  post: Post | null;
  me: { id: string; username: string };
  onClose: () => void;
  onOpenProfile: (username: string) => void;
  onCommentAdded?: (postId: string) => void;
}) {
  const { toast } = useToast();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);

  const load = useCallback(async (postId: string) => {
    setLoading(true);
    try {
      const res = await api<{ comments: Comment[] }>(`/api/posts/${postId}/comments?limit=50`);
      setComments(res.comments);
    } catch {
      toast("Could not load comments.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!post) return;
    const t = window.setTimeout(() => {
      setLiked(post.likedByMe);
      setLikeCount(post.likeCount);
      setBody("");
      setReplyTo(null);
      void load(post.id);
    }, 0);
    return () => window.clearTimeout(t);
  }, [post, load]);

  if (!post) return null;

  async function toggleLike() {
    const prev = liked;
    setLiked(!liked);
    setLikeCount(likeCount + (liked ? -1 : 1));
    try {
      const res = await api<{ liked: boolean; likeCount: number }>(`/api/posts/${post!.id}/like`, { method: "POST" });
      setLiked(res.liked);
      setLikeCount(res.likeCount);
    } catch {
      setLiked(prev);
      toast("Could not update like.", "error");
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || !post) return;
    try {
      await api(`/api/posts/${post.id}/comment`, {
        method: "POST",
        body: JSON.stringify({ body: text, parentId: replyTo ?? undefined }),
      });
      setBody("");
      setReplyTo(null);
      await load(post.id);
      onCommentAdded?.(post.id);
      toast("Comment posted");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not post comment.", "error");
    }
  }

  return (
    <Modal open onClose={onClose} label={`Post by ${post.author.username}`} wide>
      <div className="flex max-h-[92vh] flex-col md:flex-row">
        <div className="flex items-center justify-center bg-black md:w-[58%]">
          <div className="w-full max-w-[560px]">
            <PostMedia post={post} />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:w-[42%]">
          <header className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
            <button type="button" onClick={() => onOpenProfile(post.author.username)} aria-label={`View ${post.author.username}'s profile`}>
              <Avatar user={post.author} size={34} ring />
            </button>
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => onOpenProfile(post.author.username)} className="text-sm font-semibold hover:opacity-70">
                {post.author.username}
              </button>
              {post.location ? <p className="truncate text-xs text-[var(--text-secondary)]">{post.location}</p> : null}
            </div>
            <IconButton label="Close" onClick={onClose}>
              <CloseIcon size={20} />
            </IconButton>
          </header>

          <div className="prism-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {post.caption ? (
              <div className="mb-4 flex gap-3">
                <Avatar user={post.author} size={32} />
                <p className="text-sm leading-snug">
                  <span className="mr-1.5 font-semibold">{post.author.username}</span>
                  <CaptionText caption={post.caption} onOpenProfile={onOpenProfile} />
                  <span className="mt-1 block text-xs text-[var(--text-muted)]">{timeAgo(post.createdAt)}</span>
                </p>
              </div>
            ) : null}

            {loading ? (
              <div className="flex flex-col gap-3" aria-label="Loading comments">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3">
                    <div className="prism-skeleton h-8 w-8 rounded-full" />
                    <div className="flex-1">
                      <div className="prism-skeleton h-3 w-2/3 rounded" />
                      <div className="prism-skeleton mt-1.5 h-3 w-1/2 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : comments.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-secondary)]">No comments yet. Start the conversation.</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {comments.map((c) => (
                  <li key={c.id}>
                    <div className="flex gap-3">
                      <button type="button" onClick={() => onOpenProfile(c.author.username)} aria-label={`View ${c.author.username}'s profile`}>
                        <Avatar user={c.author} size={32} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug">
                          <button type="button" className="mr-1.5 font-semibold hover:opacity-70" onClick={() => onOpenProfile(c.author.username)}>
                            {c.author.username}
                          </button>
                          {c.body}
                        </p>
                        <div className="mt-1 flex items-center gap-3 text-xs text-[var(--text-muted)]">
                          <span>{timeAgo(c.createdAt)}</span>
                          <button type="button" className="hover:text-[var(--text-primary)]" onClick={() => setReplyTo(c.id)}>
                            Reply
                          </button>
                        </div>
                        {c.replies.length > 0 ? (
                          <ul className="mt-3 flex flex-col gap-3">
                            {c.replies.map((r) => (
                              <li key={r.id} className="flex gap-3">
                                <Avatar user={r.author} size={28} />
                                <div>
                                  <p className="text-sm leading-snug">
                                    <span className="mr-1.5 font-semibold">{r.author.username}</span>
                                    {r.body}
                                  </p>
                                  <span className="text-xs text-[var(--text-muted)]">{timeAgo(r.createdAt)}</span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-2">
              <IconButton label={liked ? "Unlike" : "Like"} onClick={() => void toggleLike()} className={liked ? "text-[var(--danger)]" : ""}>
                <HeartIcon size={24} filled={liked} />
              </IconButton>
              <span className="text-sm font-semibold">{likeCount} likes</span>
              <span className="text-xs text-[var(--text-muted)]">• {timeAgo(post.createdAt)}</span>
            </div>
            {replyTo ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                Replying…{" "}
                <button type="button" className="font-semibold text-[var(--accent)]" onClick={() => setReplyTo(null)}>
                  Cancel
                </button>
              </p>
            ) : null}
            <form onSubmit={(e) => void submit(e)} className="mt-2 flex items-center gap-2">
              <label htmlFor="comment-input" className="sr-only">
                Add a comment
              </label>
              <input
                id="comment-input"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Add a comment…"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--text-muted)]"
                maxLength={500}
              />
              {body.trim() ? (
                <Button type="submit" variant="text" size="sm">
                  Post
                </Button>
              ) : null}
            </form>
            <p className="sr-only">Signed in as {me.username}</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
