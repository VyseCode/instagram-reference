"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, timeAgo } from "@/components/api";
import type { StoryGroup } from "@/components/types";
import { Avatar, IconButton, useToast } from "@/components/ui/primitives";
import { FilteredScene } from "@/components/MediaCard";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, SendIcon } from "@/components/icons";

export function StoryViewer({
  groups,
  startGroup,
  meId,
  onClose,
  onOpenProfile,
}: {
  groups: StoryGroup[];
  startGroup: number;
  meId: string;
  onClose: () => void;
  onOpenProfile: (username: string) => void;
}) {
  const { toast } = useToast();
  const [groupIdx, setGroupIdx] = useState(startGroup);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [reply, setReply] = useState("");
  const timer = useRef<number | null>(null);
  const group = groups[groupIdx];
  const story = group?.stories[storyIdx];

  const advance = useCallback(() => {
    if (!group) return;
    if (storyIdx < group.stories.length - 1) {
      setStoryIdx(storyIdx + 1);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx(groupIdx + 1);
      setStoryIdx(0);
    } else {
      onClose();
    }
  }, [group, storyIdx, groupIdx, groups.length, onClose]);

  const back = useCallback(() => {
    if (storyIdx > 0) setStoryIdx(storyIdx - 1);
    else if (groupIdx > 0) {
      setGroupIdx(groupIdx - 1);
      setStoryIdx(groups[groupIdx - 1].stories.length - 1);
    }
  }, [storyIdx, groupIdx, groups]);

  // Progress + auto-advance (5s per story).
  useEffect(() => {
    const pt = window.setTimeout(() => setProgress(0), 0);
    if (!story) return;
    const started = Date.now();
    timer.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - started) / 5000) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (timer.current) window.clearInterval(timer.current);
        advance();
      }
    }, 50);
    return () => {
      window.clearTimeout(pt);
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [story?.id, advance, story]);

  // Mark seen.
  useEffect(() => {
    if (!story) return;
    void api(`/api/stories/${story.id}/seen`, { method: "POST" }).catch(() => {});
  }, [story]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") advance();
      if (e.key === "ArrowLeft") back();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, back, onClose]);

  if (!group || !story) return null;
  const isMine = story.author.id === meId;

  async function sendReply() {
    const body = reply.trim();
    if (!body) return;
    try {
      await api(`/api/stories/${story!.id}/reply`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      setReply("");
      toast("Reply sent (simulated DM)");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not send reply.", "error");
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 prism-fade-in" role="dialog" aria-modal="true" aria-label={`Story by ${group.author.username}`}>
      <button type="button" aria-label="Close stories" onClick={onClose} className="absolute right-4 top-4 text-white hover:opacity-70">
        <CloseIcon size={28} />
      </button>
      {groupIdx > 0 ? (
        <button type="button" aria-label="Previous stories" onClick={back} className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
          <ChevronLeftIcon size={22} />
        </button>
      ) : null}
      {groupIdx < groups.length - 1 ? (
        <button type="button" aria-label="Next stories" onClick={advance} className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
          <ChevronRightIcon size={22} />
        </button>
      ) : null}

      <div className="relative flex h-[92vh] w-full max-w-[430px] flex-col overflow-hidden rounded-xl bg-black sm:h-[86vh]">
        <FilteredScene scene={story.scene} filter={story.filter} className="absolute inset-0 h-full w-full" label={story.caption || undefined} />
        <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/50 to-transparent px-4 pb-10 pt-3">
          <div className="flex gap-1.5" aria-hidden="true">
            {group.stories.map((s, i) => (
              <div key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/40">
                <div
                  className="h-full bg-white"
                  style={{ width: i < storyIdx ? "100%" : i === storyIdx ? `${progress}%` : "0%" }}
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <button type="button" onClick={() => onOpenProfile(group.author.username)} aria-label={`View ${group.author.username}'s profile`}>
              <Avatar user={group.author} size={34} />
            </button>
            <button type="button" onClick={() => onOpenProfile(group.author.username)} className="text-sm font-semibold text-white hover:opacity-80">
              {group.author.username}
            </button>
            <span className="text-sm text-white/70">{timeAgo(story.createdAt)}</span>
            {story.audience === "close" ? (
              <span className="rounded-full bg-[var(--success)] px-2 py-0.5 text-[11px] font-semibold text-white">Close friends</span>
            ) : null}
          </div>
        </div>

        {/* Tap zones */}
        <button type="button" aria-label="Previous story" onClick={back} className="absolute inset-y-0 left-0 w-1/3" />
        <button type="button" aria-label="Next story" onClick={advance} className="absolute inset-y-0 right-0 w-1/3" />

        {story.caption ? (
          <p className="absolute inset-x-0 bottom-24 px-6 text-center text-lg font-semibold text-white drop-shadow">{story.caption}</p>
        ) : null}

        {!isMine ? (
          <form
            className="absolute inset-x-0 bottom-0 flex items-center gap-2 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void sendReply();
            }}
          >
            <input
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder={`Reply to ${group.author.username}…`}
              aria-label={`Reply to ${group.author.username}`}
              className="flex-1 rounded-full border border-white/60 bg-transparent px-4 py-2.5 text-sm text-white placeholder:text-white/70 focus:outline-none focus:ring-2 focus:ring-white/70"
            />
            <IconButton label="Send reply" type="submit" className="text-white hover:bg-white/15">
              <SendIcon size={22} />
            </IconButton>
          </form>
        ) : (
          <p className="absolute inset-x-0 bottom-0 p-4 text-center text-xs text-white/70">Your story • visible for 24 hours</p>
        )}
      </div>
    </div>
  );
}
