"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, timeAgo } from "@/components/api";
import type { Conversation, MeUser, Message, PublicUser } from "@/components/types";
import { Avatar, Button, EmptyState, ErrorState, IconButton, useToast } from "@/components/ui/primitives";
import { SendIcon } from "@/components/icons";

export function MessagesView({
  me,
  activeId,
  onSelect,
  onOpenProfile,
  refreshKey,
}: {
  me: MeUser;
  activeId: string | null;
  onSelect: (id: string | null) => void;
  onOpenProfile: (u: string) => void;
  refreshKey: number;
}) {
  const { toast } = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newUserQuery, setNewUserQuery] = useState("");
  const [newUserResults, setNewUserResults] = useState<PublicUser[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await api<{ conversations: Conversation[] }>("/api/conversations");
      setConversations(res.conversations);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadConversations(), 0);
    return () => window.clearTimeout(t);
  }, [loadConversations, refreshKey]);

  useEffect(() => {
    if (!activeId) {
      const t = window.setTimeout(() => setMessages([]), 0);
      return () => window.clearTimeout(t);
    }
    let cancelled = false;
    void api<{ messages: Message[] }>(`/api/conversations/${activeId}/messages?limit=100`)
      .then((res) => {
        if (!cancelled) setMessages(res.messages);
      })
      .catch(() => {
        if (!cancelled) toast("Could not load messages.", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, toast]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  useEffect(() => {
    if (newUserQuery.trim().length < 2) {
      const t = window.setTimeout(() => setNewUserResults([]), 0);
      return () => window.clearTimeout(t);
    }
    let cancelled = false;
    const t = window.setTimeout(() => {
      void api<{ users: PublicUser[] }>(`/api/search?q=${encodeURIComponent(newUserQuery)}&limit=10`)
        .then((res) => {
          if (!cancelled) setNewUserResults(res.users.filter((u) => u.id !== me.id));
        })
        .catch(() => {});
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [newUserQuery, me.id]);

  async function startConversation(user: PublicUser) {
    try {
      const res = await api<{ conversation: Conversation }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ userId: user.id }),
      });
      setNewUserQuery("");
      setNewUserResults([]);
      await loadConversations();
      onSelect(res.conversation.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not start conversation.", "error");
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !activeId) return;
    setDraft("");
    try {
      const res = await api<{ message: Message }>(`/api/conversations/${activeId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      setMessages((prev) => [...prev, res.message]);
      void loadConversations();
    } catch (err) {
      setDraft(body);
      toast(err instanceof Error ? err.message : "Could not send message.", "error");
    }
  }

  const active = conversations.find((c) => c.id === activeId) ?? null;

  return (
    <div className="mx-auto flex h-[calc(100vh-0px)] w-full max-w-[935px] border-x border-[var(--border-subtle)] md:h-screen">
      {/* Conversation list */}
      <div className={`flex w-full flex-col border-r border-[var(--border-subtle)] md:w-[350px] ${activeId ? "hidden md:flex" : "flex"}`}>
        <div className="border-b border-[var(--border-subtle)] px-4 py-4">
          <h2 className="text-base font-semibold">{me.username}</h2>
          <div className="relative mt-3">
            <input
              value={newUserQuery}
              onChange={(e) => setNewUserQuery(e.target.value)}
              placeholder="Search people to message…"
              aria-label="Search people to message"
              className="w-full rounded-lg bg-[var(--bg-input)] px-3 py-2 text-sm outline-none placeholder:text-[var(--text-muted)] focus:ring-1 focus:ring-[var(--border-strong)]"
            />
            {newUserResults.length > 0 ? (
              <div className="prism-pop absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg bg-white shadow-[var(--shadow-menu)] ring-1 ring-black/5">
                {newUserResults.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => void startConversation(u)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-[var(--bg-hover)]"
                  >
                    <Avatar user={u} size={36} />
                    <span>
                      <span className="block text-sm font-semibold">{u.username}</span>
                      <span className="block text-xs text-[var(--text-secondary)]">{u.displayName}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="prism-scroll min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <p className="px-4 py-6 text-sm text-[var(--text-secondary)]">Loading conversations…</p>
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadConversations()} />
          ) : conversations.length === 0 ? (
            <EmptyState title="No messages yet" body="Search for someone above to start a conversation." />
          ) : (
            <ul>
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(c.id)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--bg-hover)] ${c.id === activeId ? "bg-[var(--bg-active)]" : ""}`}
                    aria-current={c.id === activeId}
                  >
                    <Avatar user={c.other} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{c.other.username}</span>
                      <span className={`block truncate text-[13px] ${c.unreadCount > 0 ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>
                        {c.lastMessagePreview
                          ? `${c.lastMessageByMe ? "You: " : ""}${c.lastMessagePreview}`
                          : "Say hello"}
                        {c.lastMessageAt ? ` • ${timeAgo(c.lastMessageAt)}` : ""}
                      </span>
                    </span>
                    {c.unreadCount > 0 ? (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[11px] font-bold text-white">
                        {c.unreadCount}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Thread */}
      <div className={`min-w-0 flex-1 flex-col ${activeId ? "flex" : "hidden md:flex"}`}>
        {active ? (
          <>
            <header className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <button type="button" onClick={() => onSelect(null)} className="text-sm font-semibold text-[var(--accent)] md:hidden">
                Back
              </button>
              <button type="button" onClick={() => onOpenProfile(active.other.username)} aria-label={`View ${active.other.username}'s profile`}>
                <Avatar user={active.other} size={36} />
              </button>
              <button type="button" onClick={() => onOpenProfile(active.other.username)} className="text-left">
                <span className="block text-sm font-semibold">{active.other.username}</span>
                <span className="block text-xs text-[var(--text-secondary)]">{active.other.displayName}</span>
              </button>
            </header>
            <div ref={scrollRef} className="prism-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <Avatar user={active.other} size={72} />
                  <p className="font-semibold">{active.other.username}</p>
                  <p className="text-sm text-[var(--text-secondary)]">Say hi to {active.other.displayName || active.other.username}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {messages.map((m) => {
                    const mine = m.senderId === me.id;
                    return (
                      <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[70%] rounded-2xl px-3.5 py-2 text-sm leading-snug ${
                            mine
                              ? "bg-[var(--accent)] text-white"
                              : "border border-[var(--border-subtle)] bg-white text-[var(--text-primary)]"
                          }`}
                        >
                          {m.body}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <form onSubmit={(e) => void send(e)} className="flex items-center gap-2 border-t border-[var(--border-subtle)] p-3">
              <label htmlFor="dm-input" className="sr-only">
                Message {active.other.username}
              </label>
              <input
                id="dm-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Message…"
                maxLength={1000}
                className="flex-1 rounded-full border border-[var(--border-subtle)] px-4 py-2.5 text-sm outline-none focus:border-[var(--border-strong)]"
              />
              {draft.trim() ? (
                <Button type="submit" variant="text" size="sm">
                  Send
                </Button>
              ) : (
                <IconButton label="Send message" type="submit">
                  <SendIcon size={22} />
                </IconButton>
              )}
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[var(--text-primary)]">
              <SendIcon size={36} />
            </span>
            <p className="text-xl font-light">Your messages</p>
            <p className="max-w-xs text-sm text-[var(--text-secondary)]">Send private messages to a friend or group. Messages here are simulated locally.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------- Suggestions ------------------------------ */
