"use client";

import { useCallback, useEffect, useState } from "react";
import { api, formatCount } from "@/components/api";
import type { Collection, MeUser, Post, PublicUser } from "@/components/types";
import { Avatar, Button, EmptyState, ErrorState, Modal, Switch, useToast } from "@/components/ui/primitives";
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
  const [collections, setCollections] = useState<Collection[]>([]);
  const [sharedCollections, setSharedCollections] = useState<Collection[]>([]);
  const [openCollection, setOpenCollection] = useState<Collection | null>(null);
  const [collectionPosts, setCollectionPosts] = useState<Post[]>([]);
  const [collectionLoading, setCollectionLoading] = useState(false);
  const [editCollection, setEditCollection] = useState<Collection | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editShared, setEditShared] = useState(false);
  const [newCollectionTitle, setNewCollectionTitle] = useState("");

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

  const loadCollections = useCallback(async () => {
    try {
      const res = await api<{ collections: Collection[] }>("/api/users/me/collections");
      setCollections(res.collections);
    } catch {
      setCollections([]);
    }
  }, []);

  const loadSharedCollections = useCallback(async () => {
    try {
      const res = await api<{ collections: Collection[] }>(`/api/users/${username}/collections`);
      setSharedCollections(res.collections);
    } catch {
      setSharedCollections([]);
    }
  }, [username]);

  useEffect(() => {
    if (!profile) return;
    const t = window.setTimeout(() => {
      if (profile.isMe) void loadCollections();
      void loadSharedCollections();
    }, 0);
    return () => window.clearTimeout(t);
  }, [profile, loadCollections, loadSharedCollections]);

  async function openCollectionDetail(c: Collection) {
    setOpenCollection(c);
    setCollectionLoading(true);
    try {
      const res = await api<{ posts: Post[] }>(`/api/users/me/collections/${c.id}/posts?limit=50`);
      setCollectionPosts(res.posts);
    } catch {
      setCollectionPosts([]);
      toast("Could not load this collection.", "error");
    } finally {
      setCollectionLoading(false);
    }
  }

  async function createCollection(e: React.FormEvent) {
    e.preventDefault();
    const title = newCollectionTitle.trim();
    if (!title) return;
    try {
      const res = await api<{ collection: Collection }>("/api/users/me/collections", {
        method: "POST",
        body: JSON.stringify({ title, isShared: false }),
      });
      setCollections((prev) => [res.collection, ...prev]);
      setNewCollectionTitle("");
      toast(`Created collection “${title}”`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not create collection.", "error");
    }
  }

  async function saveCollectionEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editCollection) return;
    try {
      const res = await api<{ collection: Collection }>(`/api/users/me/collections/${editCollection.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: editTitle.trim(), isShared: editShared }),
      });
      setCollections((prev) => prev.map((c) => (c.id === res.collection.id ? res.collection : c)));
      if (openCollection?.id === res.collection.id) setOpenCollection(res.collection);
      setEditCollection(null);
      toast("Collection updated");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update collection.", "error");
    }
  }

  async function removeCollection(c: Collection) {
    try {
      await api(`/api/users/me/collections/${c.id}`, { method: "DELETE" });
      setCollections((prev) => prev.filter((x) => x.id !== c.id));
      setOpenCollection(null);
      setEditCollection(null);
      toast(`Deleted “${c.title}” — its posts stay in Saved`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete collection.", "error");
    }
  }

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

        {tab === "saved" && isMe && openCollection ? (
          <div className="pt-4">
            <div className="flex flex-wrap items-center gap-3 pb-3">
              <button
                type="button"
                onClick={() => setOpenCollection(null)}
                className="text-sm font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)]"
              >
                ← All saved
              </button>
              <h2 className="text-base font-semibold">{openCollection.title}</h2>
              {openCollection.isShared ? (
                <span className="rounded-full bg-[var(--bg-active)] px-2 py-0.5 text-xs font-semibold">Shared</span>
              ) : null}
              <span className="text-sm text-[var(--text-secondary)]">
                {openCollection.postCount} {openCollection.postCount === 1 ? "post" : "posts"}
              </span>
              <div className="flex-1" />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditCollection(openCollection);
                  setEditTitle(openCollection.title);
                  setEditShared(openCollection.isShared);
                }}
              >
                Edit
              </Button>
            </div>
            {collectionLoading ? (
              <div className="grid grid-cols-3 gap-1 pt-2" aria-label="Loading collection">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="prism-skeleton aspect-square" />
                ))}
              </div>
            ) : collectionPosts.length === 0 ? (
              <EmptyState title="Nothing here yet" body="File saved posts into this collection from any post's Save menu." />
            ) : (
              <div className="grid grid-cols-3 gap-1 pt-2">
                {collectionPosts.map((p) => (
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
        ) : tab === "saved" && isMe ? (
          <div className="pt-4">
            <form onSubmit={(e) => void createCollection(e)} className="flex items-center gap-2 pb-4">
              <label htmlFor="new-collection" className="sr-only">
                New collection title
              </label>
              <input
                id="new-collection"
                value={newCollectionTitle}
                onChange={(e) => setNewCollectionTitle(e.target.value)}
                placeholder="New collection…"
                maxLength={40}
                className="w-full max-w-[280px] rounded-lg bg-[var(--bg-input)] px-3 py-2 text-sm outline-none placeholder:text-[var(--text-muted)] focus:ring-1 focus:ring-[var(--border-strong)]"
              />
              <Button type="submit" size="sm" disabled={!newCollectionTitle.trim()}>
                Create
              </Button>
            </form>
            {collections.length === 0 && posts.length === 0 ? (
              <EmptyState title="No saved posts yet" body="Save photos and reels to see them here, then organize them into collections." />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setOpenCollection(null)}
                    className="overflow-hidden rounded-xl border border-[var(--border-subtle)] text-left hover:bg-[var(--bg-hover)]"
                  >
                    <span className="grid aspect-[4/3] grid-cols-2 gap-0.5 bg-[var(--bg-input)]">
                      {posts.slice(0, 4).map((p) => (
                        <FilteredScene key={p.id} scene={p.slides[0]?.scene ?? "sunset-bay"} filter={p.filter} className="h-full w-full" />
                      ))}
                      {posts.length === 0 ? <span className="col-span-2 flex items-center justify-center text-xs text-[var(--text-muted)]">No saves yet</span> : null}
                    </span>
                    <span className="block px-3 py-2.5">
                      <span className="block truncate text-sm font-semibold">All saved</span>
                      <span className="block text-xs text-[var(--text-secondary)]">{posts.length} posts</span>
                    </span>
                  </button>
                  {collections.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => void openCollectionDetail(c)}
                      className="overflow-hidden rounded-xl border border-[var(--border-subtle)] text-left hover:bg-[var(--bg-hover)]"
                    >
                      <span className="grid aspect-[4/3] grid-cols-2 gap-0.5 bg-[var(--bg-input)]">
                        {c.covers.map((p) => (
                          <FilteredScene key={p.id} scene={p.slides[0]?.scene ?? "sunset-bay"} filter={p.filter} className="h-full w-full" />
                        ))}
                        {c.covers.length === 0 ? <span className="col-span-2 flex items-center justify-center text-xs text-[var(--text-muted)]">Empty</span> : null}
                      </span>
                      <span className="block px-3 py-2.5">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">{c.title}</span>
                          {c.isShared ? <span className="shrink-0 rounded-full bg-[var(--bg-active)] px-2 py-0.5 text-[11px] font-semibold">Shared</span> : null}
                        </span>
                        <span className="block text-xs text-[var(--text-secondary)]">
                          {c.postCount} {c.postCount === 1 ? "post" : "posts"}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
                {posts.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1 pt-4">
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
                ) : null}
              </>
            )}
          </div>
        ) : loading ? (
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
      {!isMe && sharedCollections.length > 0 ? (
        <section className="pt-8" aria-label="Shared collections">
          <h2 className="pb-3 text-sm font-semibold uppercase tracking-wide text-[var(--text-secondary)]">Collections</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {sharedCollections.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void openCollectionDetail(c)}
                className="overflow-hidden rounded-xl border border-[var(--border-subtle)] text-left hover:bg-[var(--bg-hover)]"
              >
                <span className="grid aspect-[4/3] grid-cols-2 gap-0.5 bg-[var(--bg-input)]">
                  {c.covers.map((p) => (
                    <FilteredScene key={p.id} scene={p.slides[0]?.scene ?? "sunset-bay"} filter={p.filter} className="h-full w-full" />
                  ))}
                  {c.covers.length === 0 ? <span className="col-span-2 flex items-center justify-center text-xs text-[var(--text-muted)]">Empty</span> : null}
                </span>
                <span className="block px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{c.title}</span>
                    <span className="shrink-0 rounded-full bg-[var(--bg-active)] px-2 py-0.5 text-[11px] font-semibold">Shared</span>
                  </span>
                  <span className="block text-xs text-[var(--text-secondary)]">
                    {c.postCount} {c.postCount === 1 ? "post" : "posts"}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <Modal open={openCollection !== null && !isMe} onClose={() => setOpenCollection(null)} label={openCollection?.title ?? "Collection"}>
        <div className="border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="text-base font-semibold">{openCollection?.title}</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Shared by @{username} • {openCollection?.postCount ?? 0} posts
          </p>
        </div>
        <div className="prism-scroll max-h-[60vh] overflow-y-auto p-3">
          {collectionLoading ? (
            <p className="px-2 py-4 text-sm text-[var(--text-secondary)]">Loading…</p>
          ) : collectionPosts.length === 0 ? (
            <p className="px-2 py-4 text-sm text-[var(--text-secondary)]">This collection is empty.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {collectionPosts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setOpenCollection(null);
                    onOpenPost(p);
                  }}
                  className="relative aspect-square overflow-hidden bg-[var(--bg-input)]"
                  aria-label={`Post by ${p.author.username}`}
                >
                  <FilteredScene scene={p.slides[0]?.scene ?? "sunset-bay"} filter={p.filter} className="h-full w-full" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal open={editCollection !== null} onClose={() => setEditCollection(null)} label="Edit collection">
        <form onSubmit={(e) => void saveCollectionEdit(e)} className="flex flex-col gap-4 px-5 py-5">
          <h2 className="text-base font-semibold">Edit collection</h2>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-collection-title" className="text-sm font-semibold">
              Title
            </label>
            <input
              id="edit-collection-title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              maxLength={40}
              required
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm outline-none focus:border-[var(--border-strong)]"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold">Share collection</p>
              <p className="text-[13px] text-[var(--text-secondary)]">Any signed-in user can view it. Only you can change it.</p>
            </div>
            <Switch checked={editShared} onChange={setEditShared} label="Share collection" />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={!editTitle.trim()}>
              Save
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditCollection(null)}>
              Cancel
            </Button>
            <div className="flex-1" />
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                if (editCollection) void removeCollection(editCollection);
              }}
            >
              Delete
            </Button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">Deleting unfiles its posts — they stay in your Saved list.</p>
        </form>
      </Modal>

      <p className="sr-only">Viewing {username} as {me.username}</p>
    </div>
  );
}

/* ---------------------------------- Search -------------------------------- */
