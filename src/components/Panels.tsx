"use client";

import { useCallback, useEffect, useState } from "react";
import { api, formatCount, timeAgo } from "@/components/api";
import type { FollowRequest, MeUser, Notification, Post, PublicUser } from "@/components/types";
import { Avatar, Button, EmptyState, ErrorState, IconButton, useToast } from "@/components/ui/primitives";
import { CloseIcon, SearchIcon } from "@/components/icons";

export function SearchPanel({
  me,
  onOpenProfile,
  onClose,
  initialQuery = "",
}: {
  me: MeUser;
  onOpenProfile: (u: string) => void;
  onClose: () => void;
  initialQuery?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [requestedIds, setRequestedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(() => {
      setLoading(true);
      void api<{ users: PublicUser[]; tags: { tag: string; count: number }[]; followingIds: string[]; requestedIds?: string[] }>(
        `/api/search?q=${encodeURIComponent(q)}&limit=20`,
      )
        .then((res) => {
          if (cancelled) return;
          setUsers(res.users);
          setTags(res.tags);
          setFollowingIds(res.followingIds);
          setRequestedIds(res.requestedIds ?? []);
        })
        .catch(() => {
          if (!cancelled) {
            setUsers([]);
            setTags([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [q]);

  async function toggleFollow(user: PublicUser) {
    const isFollowing = followingIds.includes(user.id);
    const isRequested = requestedIds.includes(user.id);
    if (user.isPrivate && !isFollowing) {
      setRequestedIds((prev) => (isRequested ? prev.filter((id) => id !== user.id) : [...prev, user.id]));
    } else {
      setFollowingIds((prev) => (isFollowing ? prev.filter((id) => id !== user.id) : [...prev, user.id]));
    }
    try {
      const res = await api<{ following: boolean; requested?: boolean }>(`/api/users/${user.username}/follow`, { method: "POST" });
      if (res.requested) {
        setRequestedIds((prev) => (prev.includes(user.id) ? prev : [...prev, user.id]));
        setFollowingIds((prev) => prev.filter((id) => id !== user.id));
      } else if (res.following) {
        setFollowingIds((prev) => (prev.includes(user.id) ? prev : [...prev, user.id]));
        setRequestedIds((prev) => prev.filter((id) => id !== user.id));
      } else {
        setFollowingIds((prev) => prev.filter((id) => id !== user.id));
        setRequestedIds((prev) => prev.filter((id) => id !== user.id));
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update follow.", "error");
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <h2 className="text-xl font-semibold">Search</h2>
        <IconButton label="Close search" onClick={onClose}>
          <CloseIcon size={20} />
        </IconButton>
      </div>
      <div className="px-4 pb-3">
        <div className="relative">
          <SearchIcon size={16} />
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
            <SearchIcon size={16} />
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Search users and hashtags"
            className="w-full rounded-lg bg-[var(--bg-input)] py-2.5 pl-10 pr-3 text-sm outline-none placeholder:text-[var(--text-muted)] focus:ring-1 focus:ring-[var(--border-strong)]"
            autoFocus
          />
        </div>
      </div>
      <div className="prism-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {loading ? (
          <p className="px-3 py-4 text-sm text-[var(--text-secondary)]">Searching…</p>
        ) : q.trim().length < 2 ? (
          tags.length > 0 ? (
            <div>
              <p className="px-3 pb-2 text-sm font-semibold">Trending hashtags</p>
              {tags.map((t) => (
                <button
                  key={t.tag}
                  type="button"
                  onClick={() => setQ(t.tag)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-active)] text-lg font-semibold">#</span>
                  <span>
                    <span className="block text-sm font-semibold">#{t.tag}</span>
                    <span className="block text-xs text-[var(--text-secondary)]">{formatCount(t.count)} posts</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="px-3 py-4 text-sm text-[var(--text-secondary)]">Search for people or hashtags.</p>
          )
        ) : users.length === 0 && tags.length === 0 ? (
          <p className="px-3 py-4 text-sm text-[var(--text-secondary)]">No results for “{q}”.</p>
        ) : (
          <>
            {users.length > 0 ? (
              <div>
                <p className="px-3 pb-1 text-sm font-semibold">Accounts</p>
                {users.map((u) => (
                  <div key={u.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-[var(--bg-hover)]">
                    <button type="button" onClick={() => onOpenProfile(u.username)} aria-label={`View ${u.username}'s profile`}>
                      <Avatar user={u} size={44} />
                    </button>
                    <button type="button" onClick={() => onOpenProfile(u.username)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-sm font-semibold">{u.username}</span>
                      <span className="block truncate text-sm text-[var(--text-secondary)]">
                        {u.displayName} • {formatCount(u.followerCount)} followers
                      </span>
                    </button>
                    {u.id !== me.id ? (
                      <Button
                        size="sm"
                        variant={followingIds.includes(u.id) || requestedIds.includes(u.id) ? "secondary" : "primary"}
                        onClick={() => void toggleFollow(u)}
                      >
                        {followingIds.includes(u.id)
                          ? "Following"
                          : requestedIds.includes(u.id)
                            ? "Requested"
                            : u.isPrivate
                              ? "Request"
                              : "Follow"}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
            {tags.length > 0 ? (
              <div className="mt-3">
                <p className="px-3 pb-1 text-sm font-semibold">Hashtags</p>
                {tags.map((t) => (
                  <button
                    key={t.tag}
                    type="button"
                    onClick={() => setQ(t.tag)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[var(--bg-hover)]"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-active)] text-lg font-semibold">#</span>
                    <span>
                      <span className="block text-sm font-semibold">#{t.tag}</span>
                      <span className="block text-xs text-[var(--text-secondary)]">{formatCount(t.count)} posts</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------ Notifications ----------------------------- */

export function NotificationsPanel({
  onOpenProfile,
  onOpenPost,
  onClose,
}: {
  onOpenProfile: (u: string) => void;
  onOpenPost: (p: Post) => void;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [items, setItems] = useState<Notification[]>([]);
  const [requests, setRequests] = useState<FollowRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [res, reqRes] = await Promise.all([
        api<{ notifications: Notification[] }>("/api/notifications?limit=30"),
        api<{ requests: FollowRequest[] }>("/api/users/me/follow-requests?limit=20").catch(() => ({ requests: [] as FollowRequest[] })),
      ]);
      setItems(res.notifications);
      setRequests(reqRes.requests);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function decideRequest(user: PublicUser, action: "accept" | "decline") {
    setRequests((prev) => prev.filter((r) => r.user.id !== user.id));
    try {
      await api(`/api/users/me/follow-requests/${user.username}/${action}`, { method: "POST" });
      toast(action === "accept" ? `Accepted ${user.username}'s follow request` : `Declined ${user.username}'s follow request`);
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update follow request.", "error");
      void load();
    }
  }

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function openItem(n: Notification) {
    if (n.postId) {
      try {
        const res = await api<{ post: Post }>(`/api/posts/${n.postId}`);
        onOpenPost(res.post);
      } catch {
        onOpenProfile(n.actor.username);
      }
    } else {
      onOpenProfile(n.actor.username);
    }
  }

  function describe(n: Notification): string {
    switch (n.type) {
      case "like":
        return "liked your post.";
      case "comment":
        return `commented: ${n.preview || "…"}`;
      case "follow":
        return "started following you.";
      case "follow_request":
        return "requested to follow you.";
      case "mention":
        return `mentioned you: ${n.preview || "…"}`;
      case "remix":
        return "remixed your post.";
      case "story_reply":
        return `replied to your story: ${n.preview || "…"}`;
      default:
        return "";
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <h2 className="text-xl font-semibold">Notifications</h2>
        <IconButton label="Close notifications" onClick={onClose}>
          <CloseIcon size={20} />
        </IconButton>
      </div>
      <div className="prism-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {requests.length > 0 ? (
          <div className="border-b border-[var(--border-subtle)] px-3 pb-3 pt-1">
            <h3 className="pb-1 text-sm font-semibold">Follow requests ({requests.length})</h3>
            <ul>
              {requests.map((r) => (
                <li key={r.user.id} className="flex items-center gap-3 rounded-lg px-1 py-2">
                  <button type="button" onClick={() => onOpenProfile(r.user.username)} aria-label={`View ${r.user.username}'s profile`}>
                    <Avatar user={r.user} size={44} />
                  </button>
                  <span className="min-w-0 flex-1 text-sm leading-snug">
                    <strong className="font-semibold">{r.user.username}</strong> requested to follow you.{" "}
                    <span className="text-[var(--text-muted)]">{timeAgo(r.requestedAt)}</span>
                  </span>
                  <Button size="sm" onClick={() => void decideRequest(r.user, "accept")}>
                    Accept
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void decideRequest(r.user, "decline")}>
                    Decline
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {loading ? (
          <div className="flex flex-col gap-3 px-3 py-2" aria-label="Loading notifications">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="prism-skeleton h-11 w-11 rounded-full" />
                <div className="prism-skeleton h-3 flex-1 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : items.length === 0 && requests.length === 0 ? (
          <EmptyState title="No notifications yet" body="Likes, comments, follows and mentions will show up here." />
        ) : (
          <ul>
            {items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => void openItem(n)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[var(--bg-hover)]"
                >
                  <Avatar user={n.actor} size={44} />
                  <span className="min-w-0 flex-1 text-sm leading-snug">
                    <strong className="font-semibold">{n.actor.username}</strong> {describe(n)}{" "}
                    <span className="text-[var(--text-muted)]">{timeAgo(n.createdAt)}</span>
                  </span>
                  {!n.read ? <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" aria-label="Unread" /> : null}
                  {n.postId ? (
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-md bg-[var(--bg-input)]" aria-hidden="true">
                      <span className="block h-full w-full bg-gradient-to-br from-orange-300 via-pink-400 to-purple-500" />
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------- DMs ----------------------------------- */
