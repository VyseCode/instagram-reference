"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/components/api";
import type { FollowRequest, MeUser, Post, PublicUser, StoryGroup, Suggestion } from "@/components/types";
import { Avatar, Button, Field, IconButton, Modal, Switch, inputClass, useToast } from "@/components/ui/primitives";
import { ExploreView, FeedView, ReelsView } from "@/components/FeedViews";
import { ProfileView } from "@/components/ProfileView";
import { NotificationsPanel, SearchPanel } from "@/components/Panels";
import { MessagesView } from "@/components/MessagesView";
import { InsightsView, SuggestionsRail } from "@/components/RailViews";
import { CreatePostModal, CreateStoryModal } from "@/components/CreatePost";
import { PostDetail } from "@/components/PostDetail";
import { StoryViewer } from "@/components/StoryViewer";
import {
  CloseIcon,
  CompassIcon,
  CreateIcon,
  HeartIcon,
  HomeIcon,
  MessengerIcon,
  MoreIcon,
  PrismLogo,
  ReelsIcon,
  SearchIcon,
  SettingsIcon,
} from "@/components/icons";

type View = "home" | "explore" | "reels" | "messages" | "profile" | "settings";
type Panel = "search" | "notifications" | null;

type FollowListUser = { user: PublicUser; isFollowing: boolean; requested?: boolean; isMe: boolean };

function AuthScreen({ onAuthed }: { onAuthed: (u: MeUser) => void }) {
  const { toast } = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("maya.frames@example.test");
  const [password, setPassword] = useState("Demo1234!");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") {
        const res = await api<{ user: PublicUser }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
        });
        const meRes = await api<{ user: MeUser | null }>("/api/auth/me");
        onAuthed(meRes.user ?? (res.user as MeUser));
      } else {
        await api("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            username: username.trim().toLowerCase(),
            displayName: displayName.trim(),
          }),
        });
        const meRes = await api<{ user: MeUser | null }>("/api/auth/me");
        if (meRes.user) onAuthed(meRes.user);
        toast("Welcome to Prism");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)] px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-white px-10 pb-8 pt-10">
          <div className="mb-8 flex flex-col items-center gap-3">
            <PrismLogo size={52} />
            <h1 className="text-[28px] font-semibold tracking-tight">Prism</h1>
            <p className="text-center text-sm leading-snug text-[var(--text-secondary)]">
              Share the light. A fictional photo-sharing reference app.
            </p>
          </div>
          <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
            {mode === "register" ? (
              <>
                <Field label="Username" htmlFor="auth-username">
                  <input id="auth-username" value={username} onChange={(e) => setUsername(e.target.value)} required placeholder="username" className={inputClass} autoComplete="username" />
                </Field>
                <Field label="Full name" htmlFor="auth-name">
                  <input id="auth-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Display name (optional)" className={inputClass} autoComplete="name" />
                </Field>
              </>
            ) : null}
            <Field label="Email" htmlFor="auth-email">
              <input id="auth-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Email" className={inputClass} autoComplete="email" />
            </Field>
            <Field label="Password" htmlFor="auth-password">
              <input id="auth-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Password" className={inputClass} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            </Field>
            {error ? (
              <p className="text-center text-sm text-[var(--danger)]" role="alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" loading={busy} className="mt-1 w-full">
              {mode === "login" ? "Log in" : "Sign up"}
            </Button>
          </form>
          <p className="mt-4 text-center text-xs leading-relaxed text-[var(--text-muted)]">
            Demo: maya.frames@example.test / Demo1234! — run <code className="rounded bg-[var(--bg-active)] px-1">npm run seed</code> first if needed.
          </p>
        </div>
        <div className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-white px-6 py-4 text-center text-sm">
          {mode === "login" ? (
            <>
              Don&apos;t have an account?{" "}
              <button type="button" className="font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)]" onClick={() => setMode("register")}>
                Sign up
              </button>
            </>
          ) : (
            <>
              Have an account?{" "}
              <button type="button" className="font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)]" onClick={() => setMode("login")}>
                Log in
              </button>
            </>
          )}
        </div>
        <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
          Prism is a fictional reference implementation inspired by Instagram web. Not affiliated with Instagram or Meta. All data is fictional and stored locally.
        </p>
      </div>
    </div>
  );
}

function SettingsView({
  me,
  onUpdated,
  onOpenPost,
}: {
  me: MeUser;
  onUpdated: (u: MeUser) => void;
  onOpenPost: (p: Post) => void;
}) {
  const { toast } = useToast();
  const [section, setSection] = useState<"edit" | "notifications" | "privacy" | "security" | "close" | "requests" | "insights">("edit");
  const [displayName, setDisplayName] = useState(me.displayName);
  const [bio, setBio] = useState(me.bio);
  const [link, setLink] = useState(me.link);
  const [avatarHue, setAvatarHue] = useState(me.avatarHue);
  const [isPrivate, setIsPrivate] = useState(me.isPrivate);
  const [prefs, setPrefs] = useState(me.notifPrefs);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [closeFriends, setCloseFriends] = useState<PublicUser[]>([]);
  const [closeQuery, setCloseQuery] = useState("");
  const [closeResults, setCloseResults] = useState<PublicUser[]>([]);
  const [followRequests, setFollowRequests] = useState<FollowRequest[]>([]);

  const refreshMe = useCallback(async () => {
    const res = await api<{ user: MeUser | null }>("/api/auth/me");
    if (res.user) onUpdated(res.user);
    return res.user;
  }, [onUpdated]);

  useEffect(() => {
    void api<{ closeFriends: PublicUser[] }>("/api/users/me/close-friends")
      .then((r) => setCloseFriends(r.closeFriends))
      .catch(() => setCloseFriends([]));
  }, []);

  const loadFollowRequests = useCallback(async () => {
    try {
      const res = await api<{ requests: FollowRequest[] }>("/api/users/me/follow-requests?limit=50");
      setFollowRequests(res.requests);
    } catch {
      setFollowRequests([]);
    }
  }, []);

  useEffect(() => {
    if (section !== "requests") return;
    const t = window.setTimeout(() => void loadFollowRequests(), 0);
    return () => window.clearTimeout(t);
  }, [section, loadFollowRequests]);

  async function decideFollowRequest(user: PublicUser, action: "accept" | "decline") {
    setFollowRequests((prev) => prev.filter((r) => r.user.id !== user.id));
    try {
      await api(`/api/users/me/follow-requests/${user.username}/${action}`, { method: "POST" });
      toast(action === "accept" ? `Accepted ${user.username}'s follow request` : `Declined ${user.username}'s follow request`);
      await refreshMe();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update follow request.", "error");
      void loadFollowRequests();
    }
  }

  useEffect(() => {
    if (closeQuery.trim().length < 2) {
      const t = window.setTimeout(() => setCloseResults([]), 0);
      return () => window.clearTimeout(t);
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      void api<{ users: PublicUser[] }>(`/api/search?q=${encodeURIComponent(closeQuery)}&limit=10`)
        .then((r) => {
          if (!cancelled) setCloseResults(r.users.filter((u) => u.id !== me.id));
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [closeQuery, me.id]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/users/me", {
        method: "PATCH",
        body: JSON.stringify({ displayName: displayName.trim(), bio: bio.trim(), link: link.trim(), avatarHue }),
      });
      await refreshMe();
      toast("Profile saved");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save profile.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function savePrefs(next: typeof prefs) {
    setPrefs(next);
    try {
      await api("/api/users/me", { method: "PATCH", body: JSON.stringify({ notifPrefs: next }) });
      await refreshMe();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save preferences.", "error");
    }
  }

  async function savePrivacy(next: boolean) {
    setIsPrivate(next);
    try {
      await api("/api/users/me", { method: "PATCH", body: JSON.stringify({ isPrivate: next }) });
      await refreshMe();
      toast(next ? "Account set to private" : "Account set to public");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update privacy.", "error");
    }
  }

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      toast("Password changed");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not change password.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function toggleClose(user: PublicUser) {
    try {
      const res = await api<{ closeFriends: string[] }>(`/api/users/me/close-friends/${user.username}`, { method: "POST" });
      const isClose = res.closeFriends.includes(user.id);
      setCloseFriends((prev) => (isClose ? [...prev.filter((u) => u.id !== user.id), user] : prev.filter((u) => u.id !== user.id)));
      toast(isClose ? `Added @${user.username} to close friends` : `Removed @${user.username} from close friends`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update close friends.", "error");
    }
  }

  const nav: { id: typeof section; label: string }[] = [
    { id: "edit", label: "Edit profile" },
    { id: "notifications", label: "Notifications" },
    { id: "privacy", label: "Privacy" },
    { id: "security", label: "Security" },
    { id: "close", label: "Close friends" },
    { id: "requests", label: "Follow requests" },
    { id: "insights", label: "Insights" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[935px] flex-col gap-0 px-4 py-6 md:flex-row md:gap-10">
      <nav className="mb-6 flex gap-1 overflow-x-auto md:mb-0 md:w-[220px] md:shrink-0 md:flex-col" aria-label="Settings">
        {nav.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => setSection(n.id)}
            aria-current={section === n.id}
            className={`whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-sm font-medium ${section === n.id ? "bg-[var(--bg-active)] font-semibold" : "hover:bg-[var(--bg-hover)]"}`}
          >
            {n.label}
          </button>
        ))}
      </nav>

      <div className="min-w-0 flex-1">
        {section === "edit" ? (
          <form onSubmit={(e) => void saveProfile(e)} className="flex max-w-[560px] flex-col gap-4">
            <h2 className="text-xl font-semibold">Edit profile</h2>
            <div className="flex items-center gap-4">
              <Avatar user={me} size={56} />
              <div>
                <p className="font-semibold">{me.username}</p>
                <p className="text-sm text-[var(--text-secondary)]">{me.email}</p>
              </div>
            </div>
            <Field label="Display name" htmlFor="set-name">
              <input id="set-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} className={inputClass} />
            </Field>
            <Field label="Bio" htmlFor="set-bio" hint={`${bio.length}/150`}>
              <textarea id="set-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={150} rows={3} className={`${inputClass} resize-none`} />
            </Field>
            <Field label="Link" htmlFor="set-link">
              <input id="set-link" value={link} onChange={(e) => setLink(e.target.value)} maxLength={120} placeholder="your-site.example" className={inputClass} />
            </Field>
            <Field label={`Avatar color (${avatarHue}°)`} htmlFor="set-hue">
              <input id="set-hue" type="range" min={0} max={360} value={avatarHue} onChange={(e) => setAvatarHue(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
            </Field>
            <div>
              <Button type="submit" loading={busy}>
                Submit
              </Button>
            </div>
          </form>
        ) : section === "notifications" ? (
          <div className="flex max-w-[560px] flex-col gap-1">
            <h2 className="mb-2 text-xl font-semibold">Notifications</h2>
            <p className="mb-4 text-sm text-[var(--text-secondary)]">Choose what Prism can notify you about. Preferences are saved on your account.</p>
            {(
              [
                ["likes", "Likes", "When someone likes your post"],
                ["comments", "Comments", "When someone comments on your post"],
                ["follows", "New followers", "When someone starts following you"],
                ["mentions", "Mentions", "When someone mentions you in a caption"],
              ] as const
            ).map(([key, label, hint]) => (
              <div key={key} className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] py-3">
                <div>
                  <p className="text-sm font-semibold">{label}</p>
                  <p className="text-[13px] text-[var(--text-secondary)]">{hint}</p>
                </div>
                <Switch checked={prefs[key]} onChange={(v) => void savePrefs({ ...prefs, [key]: v })} label={label} />
              </div>
            ))}
          </div>
        ) : section === "privacy" ? (
          <div className="flex max-w-[560px] flex-col gap-4">
            <h2 className="text-xl font-semibold">Privacy</h2>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-subtle)] px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Private account</p>
                <p className="text-[13px] text-[var(--text-secondary)]">Only approved followers can see your posts and stories.</p>
              </div>
              <Switch checked={isPrivate} onChange={(v) => void savePrivacy(v)} label="Private account" />
            </div>
            <p className="text-sm text-[var(--text-secondary)]">Signed in as {me.email}. Your session uses an httpOnly cookie; log out from the More menu to end it.</p>
            <p className="text-sm text-[var(--text-secondary)]">
              {isPrivate
                ? "New followers send a request you approve in Follow requests. Turning this off accepts any pending requests."
                : "When this is on, new followers must be approved before they can see your posts and stories."}
            </p>
          </div>
        ) : section === "requests" ? (
          <div className="flex max-w-[560px] flex-col gap-4">
            <h2 className="text-xl font-semibold">Follow requests</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              People who asked to follow your {me.isPrivate ? "private" : "account"}. Accepting lets them see your posts and stories.
            </p>
            {followRequests.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No pending follow requests.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {followRequests.map((r) => (
                  <li key={r.user.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-[var(--bg-hover)]">
                    <Avatar user={r.user} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{r.user.username}</span>
                      <span className="block truncate text-xs text-[var(--text-secondary)]">{r.user.displayName}</span>
                    </span>
                    <Button size="sm" onClick={() => void decideFollowRequest(r.user, "accept")}>
                      Accept
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => void decideFollowRequest(r.user, "decline")}>
                      Decline
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : section === "security" ? (
          <form onSubmit={(e) => void changePw(e)} className="flex max-w-[560px] flex-col gap-4">
            <h2 className="text-xl font-semibold">Security</h2>
            <Field label="Current password" htmlFor="pw-current">
              <input id="pw-current" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required className={inputClass} autoComplete="current-password" />
            </Field>
            <Field label="New password" htmlFor="pw-new" hint="At least 8 characters">
              <input id="pw-new" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} className={inputClass} autoComplete="new-password" />
            </Field>
            <div>
              <Button type="submit" loading={busy}>
                Change password
              </Button>
            </div>
          </form>
        ) : section === "close" ? (
          <div className="flex max-w-[560px] flex-col gap-4">
            <h2 className="text-xl font-semibold">Close friends</h2>
            <p className="text-sm text-[var(--text-secondary)]">Stories you share with close friends only appear for people on this list (plus you).</p>
            <Field label="Add someone" htmlFor="close-search">
              <input id="close-search" value={closeQuery} onChange={(e) => setCloseQuery(e.target.value)} placeholder="Search by username or name…" className={inputClass} />
            </Field>
            {closeResults.length > 0 ? (
              <ul className="overflow-hidden rounded-lg border border-[var(--border-subtle)]">
                {closeResults.map((u) => {
                  const isClose = closeFriends.some((c) => c.id === u.id);
                  return (
                    <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
                      <Avatar user={u} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{u.username}</span>
                        <span className="block truncate text-xs text-[var(--text-secondary)]">{u.displayName}</span>
                      </span>
                      <Button variant={isClose ? "secondary" : "primary"} size="sm" onClick={() => void toggleClose(u)}>
                        {isClose ? "Remove" : "Add"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <div>
              <h3 className="mb-2 text-sm font-semibold">Your close friends ({closeFriends.length})</h3>
              {closeFriends.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No close friends yet. Search above to add someone.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {closeFriends.map((u) => (
                    <li key={u.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-[var(--bg-hover)]">
                      <Avatar user={u} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{u.username}</span>
                        <span className="block truncate text-xs text-[var(--text-secondary)]">{u.displayName}</span>
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => void toggleClose(u)}>
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <InsightsView onOpenPost={onOpenPost} />
        )}
      </div>
    </div>
  );
}

function FollowListModal({
  username,
  kind,
  me,
  onClose,
  onOpenProfile,
}: {
  username: string;
  kind: "followers" | "following";
  me: MeUser;
  onClose: () => void;
  onOpenProfile: (u: string) => void;
}) {
  const { toast } = useToast();
  const [users, setUsers] = useState<FollowListUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void api<{ users: FollowListUser[] }>(`/api/users/${username}/${kind}?limit=50`)
      .then((r) => {
        if (!cancelled) setUsers(r.users);
      })
      .catch(() => {
        if (!cancelled) toast("Could not load list.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username, kind, toast]);

  async function toggle(u: PublicUser) {
    const entry = users.find((x) => x.user.id === u.id);
    const wasFollowing = entry?.isFollowing;
    const wasRequested = entry?.requested;
    setUsers((prev) =>
      prev.map((x) =>
        x.user.id === u.id
          ? u.isPrivate && !wasFollowing
            ? { ...x, requested: !wasRequested }
            : { ...x, isFollowing: !wasFollowing }
          : x,
      ),
    );
    try {
      const res = await api<{ following: boolean; requested?: boolean }>(`/api/users/${u.username}/follow`, { method: "POST" });
      setUsers((prev) =>
        prev.map((x) => (x.user.id === u.id ? { ...x, isFollowing: res.following, requested: Boolean(res.requested) } : x)),
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update follow.", "error");
    }
  }

  return (
    <Modal open onClose={onClose} label={`${kind} of ${username}`}>
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 className="text-base font-semibold capitalize">{kind}</h2>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon size={20} />
        </IconButton>
      </div>
      <div className="prism-scroll max-h-[60vh] overflow-y-auto px-2 py-2">
        {loading ? (
          <p className="px-3 py-6 text-sm text-[var(--text-secondary)]">Loading…</p>
        ) : users.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-[var(--text-secondary)]">No {kind} yet.</p>
        ) : (
          <ul>
            {users.map(({ user, isFollowing, requested, isMe }) => (
              <li key={user.id} className="flex items-center gap-3 px-2 py-2">
                <button type="button" onClick={() => onOpenProfile(user.username)} aria-label={`View ${user.username}`}>
                  <Avatar user={user} size={44} />
                </button>
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => onOpenProfile(user.username)} className="block truncate text-sm font-semibold hover:opacity-70">
                    {user.username}
                  </button>
                  <p className="truncate text-sm text-[var(--text-secondary)]">{user.displayName}</p>
                </div>
                {!isMe ? (
                  <Button variant={isFollowing || requested ? "secondary" : "primary"} size="sm" onClick={() => void toggle(user)}>
                    {isFollowing ? "Following" : requested ? "Requested" : user.isPrivate ? "Request" : "Follow"}
                  </Button>
                ) : (
                  <span className="text-xs text-[var(--text-muted)]">You</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="sr-only">Signed in as {me.username}</p>
    </Modal>
  );
}

export function AppShell() {
  const { toast } = useToast();
  const [me, setMe] = useState<MeUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [view, setView] = useState<View>("home");
  const [panel, setPanel] = useState<Panel>(null);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [storyCreateOpen, setStoryCreateOpen] = useState(false);
  const [storyViewer, setStoryViewer] = useState<{ groups: StoryGroup[]; start: number } | null>(null);
  const [storyGroupsCache, setStoryGroupsCache] = useState<StoryGroup[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [unread, setUnread] = useState({ notifications: 0, messages: 0 });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [followList, setFollowList] = useState<{ username: string; kind: "followers" | "following" } | null>(null);
  const [searchInitialQuery, setSearchInitialQuery] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const boot = useCallback(async () => {
    try {
      const res = await api<{ user: MeUser | null; unread?: { notifications: number; messages: number } }>("/api/auth/me");
      if (res.user) {
        setMe(res.user);
        setUnread(res.unread ?? { notifications: 0, messages: 0 });
      }
    } catch {
      /* logged out */
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void boot(), 0);
    return () => window.clearTimeout(t);
  }, [boot]);

  const refreshUnread = useCallback(async () => {
    try {
      const res = await api<{ user: MeUser | null; unread?: { notifications: number; messages: number } }>("/api/auth/me");
      if (res.unread) setUnread(res.unread);
      if (res.user) setMe(res.user);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    void api<{ suggestions: Suggestion[] }>("/api/users/me/suggestions")
      .then((r) => setSuggestions(r.suggestions))
      .catch(() => setSuggestions([]));
  }, [me, refreshKey]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMoreOpen(false);
        if (panel) setPanel(null);
      }
    }
    function onClick(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [panel]);

  function openProfile(username: string) {
    setProfileUsername(username);
    setView("profile");
    setPanel(null);
  }

  function goHome() {
    setView("home");
    setPanel(null);
    setProfileUsername(null);
  }

  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    setMe(null);
    setView("home");
    setPanel(null);
    toast("Logged out");
  }

  async function messageUser(user: PublicUser) {
    try {
      const res = await api<{ conversation: { id: string } }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ userId: user.id }),
      });
      setActiveConversation(res.conversation.id);
      setView("messages");
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not open conversation.", "error");
    }
  }

  async function openStory(groupIdx: number) {
    if (groupIdx === -1) {
      setStoryCreateOpen(true);
      return;
    }
    try {
      const res = await api<{ groups: StoryGroup[] }>("/api/stories");
      setStoryGroupsCache(res.groups);
      if (res.groups[groupIdx]) setStoryViewer({ groups: res.groups, start: groupIdx });
    } catch {
      toast("Could not load stories.", "error");
    }
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-label="Loading Prism">
        <div className="flex flex-col items-center gap-3">
          <PrismLogo size={44} />
          <p className="text-sm text-[var(--text-secondary)]">Loading Prism…</p>
        </div>
      </div>
    );
  }

  if (!me) {
    return <AuthScreen onAuthed={(u) => { setMe(u); setRefreshKey((k) => k + 1); }} />;
  }

  const navItems: { id: string; label: string; icon: React.ReactNode; active: boolean; badge?: number; onClick: () => void }[] = [
    { id: "home", label: "Home", icon: <HomeIcon size={26} filled={view === "home" && !panel} />, active: view === "home" && !panel, onClick: goHome },
    {
      id: "search",
      label: "Search",
      icon: <SearchIcon size={26} />,
      active: panel === "search",
      onClick: () => { setSearchInitialQuery(""); setPanel(panel === "search" ? null : "search"); },
    },
    { id: "explore", label: "Explore", icon: <CompassIcon size={26} filled={view === "explore"} />, active: view === "explore", onClick: () => { setView("explore"); setPanel(null); } },
    { id: "reels", label: "Reels", icon: <ReelsIcon size={26} />, active: view === "reels", onClick: () => { setView("reels"); setPanel(null); } },
    {
      id: "messages",
      label: "Messages",
      icon: <MessengerIcon size={26} />,
      active: view === "messages",
      badge: unread.messages,
      onClick: () => { setView("messages"); setPanel(null); void refreshUnread(); },
    },
    {
      id: "notifications",
      label: "Notifications",
      icon: <HeartIcon size={26} filled={panel === "notifications"} />,
      active: panel === "notifications",
      badge: unread.notifications,
      onClick: async () => {
        const next = panel === "notifications" ? null : "notifications";
        setPanel(next);
        if (next === "notifications") {
          try {
            await api("/api/notifications/read", { method: "POST" });
            setUnread((u) => ({ ...u, notifications: 0 }));
          } catch {
            /* ignore */
          }
        }
      },
    },
    { id: "create", label: "Create", icon: <CreateIcon size={26} />, active: false, onClick: () => setCreateOpen(true) },
    {
      id: "profile",
      label: "Profile",
      icon: <Avatar user={me} size={26} />,
      active: view === "profile" && profileUsername === me.username,
      onClick: () => openProfile(me.username),
    },
  ];

  return (
    <div className="flex min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Left rail — desktop */}
      <header className="sticky top-0 hidden h-screen w-[72px] shrink-0 flex-col border-r border-[var(--border-subtle)] px-3 py-6 md:flex lg:w-[244px] lg:px-4">
        <button type="button" onClick={goHome} className="mb-8 flex items-center gap-3 px-2" aria-label="Prism home">
          <PrismLogo size={30} />
          <span className="hidden text-[22px] font-semibold tracking-tight lg:block">Prism</span>
        </button>
        <nav className="flex flex-col gap-1" aria-label="Primary">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void item.onClick()}
              aria-current={item.active ? "page" : undefined}
              className={`relative flex items-center gap-4 rounded-lg px-3 py-3 text-left text-[15px] transition-colors hover:bg-[var(--bg-hover)] ${item.active ? "font-bold" : "font-normal"}`}
            >
              <span className="relative shrink-0">
                {item.icon}
                {item.badge ? (
                  <span className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[11px] font-bold text-white">
                    {item.badge > 9 ? "9+" : item.badge}
                  </span>
                ) : null}
              </span>
              <span className="hidden truncate lg:block">{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="flex-1" />
        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setMoreOpen(!moreOpen)}
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            className="flex w-full items-center gap-4 rounded-lg px-3 py-3 text-[15px] hover:bg-[var(--bg-hover)]"
          >
            <MoreIcon size={26} />
            <span className="hidden lg:block">More</span>
          </button>
          {moreOpen ? (
            <div className="prism-pop absolute bottom-14 left-0 z-40 w-60 overflow-hidden rounded-xl bg-white py-2 shadow-[var(--shadow-menu)] ring-1 ring-black/5" role="menu">
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-[var(--bg-hover)]"
                onClick={() => { setMoreOpen(false); setView("settings"); setPanel(null); }}
              >
                <SettingsIcon size={20} /> Settings
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-[var(--bg-hover)]"
                onClick={() => { setMoreOpen(false); setStoryCreateOpen(true); }}
              >
                <CreateIcon size={20} /> Create story
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-[var(--bg-hover)]"
                onClick={() => { setMoreOpen(false); openProfile(me.username); }}
              >
                <Avatar user={me} size={20} /> Profile
              </button>
              <div className="my-1.5 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-[var(--bg-hover)]"
                onClick={() => void logout()}
              >
                Log out
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Slide-over panels */}
      {panel ? (
        <div className="fixed inset-y-0 left-[72px] z-40 hidden w-[397px] border-r border-[var(--border-subtle)] bg-white shadow-[var(--shadow-menu)] md:block lg:left-[244px]">
          {panel === "search" ? (
            <SearchPanel me={me} initialQuery={searchInitialQuery} onOpenProfile={openProfile} onClose={() => setPanel(null)} />
          ) : (
            <NotificationsPanel
              onOpenProfile={openProfile}
              onOpenPost={(p) => { setSelectedPost(p); setPanel(null); }}
              onClose={() => setPanel(null)}
            />
          )}
        </div>
      ) : null}

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-[var(--border-subtle)] bg-white px-4 py-2.5 md:hidden">
        <button type="button" onClick={goHome} className="flex items-center gap-2" aria-label="Prism home">
          <PrismLogo size={26} />
          <span className="text-lg font-semibold">Prism</span>
        </button>
        <div className="flex items-center gap-1">
          <IconButton label="Notifications" onClick={() => setPanel(panel === "notifications" ? null : "notifications")}>
            <span className="relative">
              <HeartIcon size={24} filled={panel === "notifications"} />
              {unread.notifications ? (
                <span className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[11px] font-bold text-white">
                  {unread.notifications > 9 ? "9+" : unread.notifications}
                </span>
              ) : null}
            </span>
          </IconButton>
          <IconButton label="Messages" onClick={() => { setView("messages"); setPanel(null); }}>
            <span className="relative">
              <MessengerIcon size={24} />
              {unread.messages ? (
                <span className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[11px] font-bold text-white">
                  {unread.messages > 9 ? "9+" : unread.messages}
                </span>
              ) : null}
            </span>
          </IconButton>
        </div>
      </div>

      {/* Mobile panels */}
      {panel ? (
        <div className="fixed inset-0 z-50 bg-white md:hidden">
          {panel === "search" ? (
            <SearchPanel me={me} initialQuery={searchInitialQuery} onOpenProfile={openProfile} onClose={() => setPanel(null)} />
          ) : (
            <NotificationsPanel
              onOpenProfile={openProfile}
              onOpenPost={(p) => { setSelectedPost(p); setPanel(null); }}
              onClose={() => setPanel(null)}
            />
          )}
        </div>
      ) : null}

      {/* Main column */}
      <main className="min-w-0 flex-1 pt-[52px] md:pt-0">
        {view === "home" ? (
          <div className="flex justify-center">
            <div className="min-w-0 flex-1">
              <FeedView
                me={me}
                refreshKey={refreshKey}
                onOpenProfile={openProfile}
                onOpenPost={setSelectedPost}
                onOpenStory={(idx) => void openStory(idx)}
              />
            </div>
            <SuggestionsRail
              me={me}
              suggestions={suggestions}
              onOpenProfile={openProfile}
              onSwitch={() => void logout()}
            />
          </div>
        ) : view === "explore" ? (
          <ExploreView
            onOpenPost={setSelectedPost}
            onSearchTag={(tag) => { setSearchInitialQuery(tag); setPanel("search"); }}
          />
        ) : view === "reels" ? (
          <ReelsView me={me} onOpenProfile={openProfile} />
        ) : view === "messages" ? (
          <MessagesView
            me={me}
            activeId={activeConversation}
            refreshKey={refreshKey}
            onSelect={(id) => { setActiveConversation(id); void refreshUnread(); }}
            onOpenProfile={openProfile}
          />
        ) : view === "settings" ? (
          <SettingsView me={me} onUpdated={setMe} onOpenPost={setSelectedPost} />
        ) : profileUsername ? (
          <ProfileView
            key={profileUsername}
            username={profileUsername}
            me={me}
            onOpenPost={setSelectedPost}
            onOpenFollowList={(username, kind) => setFollowList({ username, kind })}
            onMessage={(u) => void messageUser(u)}
            onEditProfile={() => setView("settings")}
          />
        ) : null}
        <div className="h-16 md:hidden" />
      </main>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[var(--border-subtle)] bg-white px-2 py-2 md:hidden" aria-label="Primary mobile">
        <IconButton label="Home" onClick={goHome}>
          <HomeIcon size={26} filled={view === "home"} />
        </IconButton>
        <IconButton label="Explore" onClick={() => { setView("explore"); setPanel(null); }}>
          <CompassIcon size={26} filled={view === "explore"} />
        </IconButton>
        <IconButton label="Create" onClick={() => setCreateOpen(true)}>
          <CreateIcon size={26} />
        </IconButton>
        <IconButton label="Reels" onClick={() => { setView("reels"); setPanel(null); }}>
          <ReelsIcon size={26} />
        </IconButton>
        <button type="button" onClick={() => openProfile(me.username)} aria-label="Your profile" className="rounded-full p-1">
          <Avatar user={me} size={28} />
        </button>
      </nav>

      <CreatePostModal
        open={createOpen}
        me={me}
        onClose={() => setCreateOpen(false)}
        onCreated={() => { setRefreshKey((k) => k + 1); setView("home"); }}
      />
      <CreateStoryModal
        open={storyCreateOpen}
        onClose={() => setStoryCreateOpen(false)}
        onCreated={() => setRefreshKey((k) => k + 1)}
      />
      <PostDetail
        post={selectedPost}
        me={me}
        onClose={() => setSelectedPost(null)}
        onOpenProfile={(u) => { setSelectedPost(null); openProfile(u); }}
        onCommentAdded={() => setRefreshKey((k) => k + 1)}
      />
      {storyViewer ? (
        <StoryViewer
          groups={storyViewer.groups}
          startGroup={storyViewer.start}
          meId={me.id}
          onClose={() => { setStoryViewer(null); setRefreshKey((k) => k + 1); }}
          onOpenProfile={(u) => { setStoryViewer(null); openProfile(u); }}
        />
      ) : null}
      {followList ? (
        <FollowListModal
          username={followList.username}
          kind={followList.kind}
          me={me}
          onClose={() => setFollowList(null)}
          onOpenProfile={(u) => { setFollowList(null); openProfile(u); }}
        />
      ) : null}
      <p className="sr-only">Prism signed in as {me.username}. Stories loaded: {storyGroupsCache.length}.</p>
    </div>
  );
}
