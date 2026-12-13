"use client";

import { useEffect, useState } from "react";
import { api, formatCount, timeAgo } from "@/components/api";
import type { Insights, MeUser, Post, PublicUser, Suggestion } from "@/components/types";
import { Avatar, EmptyState, ErrorState, useToast } from "@/components/ui/primitives";

export function SuggestionsRail({
  me,
  suggestions,
  onOpenProfile,
  onSwitch,
}: {
  me: MeUser;
  suggestions: Suggestion[];
  onOpenProfile: (u: string) => void;
  onSwitch: () => void;
}) {
  const { toast } = useToast();
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());

  async function toggle(user: PublicUser) {
    const was = followingIds.has(user.id);
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (was) next.delete(user.id);
      else next.add(user.id);
      return next;
    });
    try {
      await api(`/api/users/${user.username}/follow`, { method: "POST" });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update follow.", "error");
    }
  }

  return (
    <aside className="hidden w-[320px] shrink-0 px-4 pt-8 xl:block" aria-label="Suggestions">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => onOpenProfile(me.username)} aria-label="View your profile">
          <Avatar user={me} size={44} />
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpenProfile(me.username)} className="block truncate text-sm font-semibold hover:opacity-70">
            {me.username}
          </button>
          <p className="truncate text-sm text-[var(--text-secondary)]">{me.displayName}</p>
        </div>
        <button type="button" onClick={onSwitch} className="text-xs font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)]">
          Switch
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--text-secondary)]">Suggested for you</h2>
        <button type="button" className="text-xs font-semibold hover:text-[var(--text-secondary)]" onClick={() => toast("Showing all suggestions in Search")}>
          See all
        </button>
      </div>
      <ul className="mt-2 flex flex-col">
        {suggestions.map((s) => (
          <li key={s.user.id} className="flex items-center gap-3 py-2">
            <button type="button" onClick={() => onOpenProfile(s.user.username)} aria-label={`View ${s.user.username}'s profile`}>
              <Avatar user={s.user} size={40} />
            </button>
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => onOpenProfile(s.user.username)} className="block truncate text-sm font-semibold hover:opacity-70">
                {s.user.username}
              </button>
              <p className="truncate text-xs text-[var(--text-secondary)]">{s.reason}</p>
            </div>
            <button
              type="button"
              onClick={() => void toggle(s.user)}
              className="text-xs font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)]"
            >
              {followingIds.has(s.user.id) ? "Following" : "Follow"}
            </button>
          </li>
        ))}
        {suggestions.length === 0 ? <li className="py-3 text-sm text-[var(--text-secondary)]">No suggestions right now.</li> : null}
      </ul>

      <nav className="mt-8 text-xs leading-relaxed text-[var(--text-muted)]" aria-label="Footer">
        <p>About • Help • Press • API • Jobs • Privacy • Terms • Locations • Language</p>
        <p className="mt-4 uppercase">© 2026 Prism — a fictional reference app</p>
      </nav>
    </aside>
  );
}

/* --------------------------------- Insights -------------------------------- */

export function InsightsView({ onOpenPost }: { onOpenPost: (p: Post) => void }) {
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<Insights>("/api/insights")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load insights."));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!data) {
    return (
      <div className="flex flex-col gap-3" aria-label="Loading insights">
        <div className="prism-skeleton h-24 rounded-lg" />
        <div className="prism-skeleton h-40 rounded-lg" />
      </div>
    );
  }

  const maxLikes = Math.max(1, ...data.byHour.map((h) => h.likes));
  const hourLabel = (h: number) => {
    if (h === 0) return "12am";
    if (h < 12) return `${h}am`;
    if (h === 12) return "12pm";
    return `${h - 12}pm`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-base font-semibold">Activity insights</h3>
        <p className="text-sm text-[var(--text-secondary)]">Computed from your own posts — likes by hour of day.</p>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {[
          { label: "Posts", value: data.totals.posts },
          { label: "Likes", value: data.totals.likes },
          { label: "Comments", value: data.totals.comments },
          { label: "Shares", value: data.totals.shares },
          { label: "Followers", value: data.totals.followers },
          { label: "Following", value: data.totals.following },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border border-[var(--border-subtle)] px-3 py-3 text-center">
            <p className="text-lg font-semibold">{formatCount(s.value)}</p>
            <p className="text-xs text-[var(--text-secondary)]">{s.label}</p>
          </div>
        ))}
      </div>

      {data.totals.posts === 0 ? (
        <EmptyState title="No insights yet" body="Publish a few posts and your best posting time will appear here." />
      ) : (
        <>
          <div className="rounded-lg border border-[var(--border-subtle)] p-4">
            <div className="mb-3 flex items-baseline justify-between">
              <h4 className="text-sm font-semibold">Likes by hour</h4>
              {data.bestHour !== null ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Best time to post: <strong className="text-[var(--text-primary)]">{hourLabel(data.bestHour)}</strong>
                </p>
              ) : null}
            </div>
            <div className="flex h-32 items-end gap-[3px]" role="img" aria-label="Bar chart of likes by hour of day">
              {data.byHour.map((row) => (
                <div key={row.hour} className="group relative flex flex-1 flex-col items-center justify-end">
                  <div
                    className={`w-full rounded-t ${row.hour === data.bestHour ? "bg-[var(--accent)]" : "bg-[var(--border-subtle)] group-hover:bg-[var(--accent)]"}`}
                    style={{ height: `${Math.max(3, (row.likes / maxLikes) * 100)}%` }}
                    title={`${hourLabel(row.hour)}: ${row.likes} likes, ${row.posts} posts`}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>12am</span>
              <span>6am</span>
              <span>12pm</span>
              <span>6pm</span>
              <span>11pm</span>
            </div>
          </div>

          {data.topPosts.length > 0 ? (
            <div>
              <h4 className="mb-2 text-sm font-semibold">Top posts</h4>
              <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
                {data.topPosts.map((p, i) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-[var(--bg-hover)]"
                      onClick={async () => {
                        try {
                          const res = await api<{ post: Post }>(`/api/posts/${p.id}`);
                          onOpenPost(res.post);
                        } catch {
                          /* ignore */
                        }
                      }}
                    >
                      <span className="w-6 text-center text-sm font-semibold text-[var(--text-muted)]">{i + 1}</span>
                      <span className="h-10 w-10 shrink-0 rounded bg-gradient-to-br from-orange-300 via-pink-400 to-purple-500" aria-hidden="true" />
                      <span className="flex-1 text-sm">
                        {formatCount(p.likeCount)} likes • {formatCount(p.commentCount)} comments
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">{timeAgo(p.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
