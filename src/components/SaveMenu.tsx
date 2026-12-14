"use client";

import { useEffect, useState } from "react";
import { api } from "@/components/api";
import type { Collection } from "@/components/types";
import { Button, Modal, useToast } from "@/components/ui/primitives";
import { CloseIcon } from "@/components/icons";

/**
 * "Save to…" picker: file a saved post into one of my collections, create a
 * new collection inline, or remove it from its collection. Shared by the
 * feed PostCard and the post-detail modal.
 */
export function SaveMenu({
  postId,
  open,
  onClose,
  onSaved,
}: {
  postId: string | null;
  open: boolean;
  onClose: () => void;
  onSaved?: (collectionId: string | null) => void;
}) {
  const { toast } = useToast();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      setLoading(true);
      void api<{ collections: Collection[] }>("/api/users/me/collections")
        .then((r) => {
          if (!cancelled) setCollections(r.collections);
        })
        .catch(() => {
          if (!cancelled) toast("Could not load your collections.", "error");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [open, toast]);

  async function fileInto(collectionId: string | null, title?: string) {
    if (!postId) return;
    try {
      const res = await api<{ saved: boolean; collectionId: string | null }>(`/api/posts/${postId}/save`, {
        method: "POST",
        body: JSON.stringify({ collectionId }),
      });
      onSaved?.(res.collectionId);
      toast(collectionId ? `Saved to ${title ?? "collection"}` : "Removed from collection");
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save post.", "error");
    }
  }

  async function createAndFile() {
    const title = newTitle.trim();
    if (!title || !postId) return;
    setCreating(true);
    try {
      const res = await api<{ collection: Collection }>("/api/users/me/collections", {
        method: "POST",
        body: JSON.stringify({ title, isShared: false }),
      });
      await fileInto(res.collection.id, res.collection.title);
      setNewTitle("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not create collection.", "error");
    } finally {
      setCreating(false);
    }
  }

  return (
    <Modal open={open && postId !== null} onClose={onClose} label="Save to collection">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 className="text-base font-semibold">Save to…</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-[var(--bg-hover)]">
          <CloseIcon size={18} />
        </button>
      </div>
      <div className="prism-scroll max-h-[55vh] overflow-y-auto px-2 py-2">
        {loading ? (
          <p className="px-3 py-4 text-sm text-[var(--text-secondary)]">Loading collections…</p>
        ) : collections.length === 0 ? (
          <p className="px-3 py-4 text-sm text-[var(--text-secondary)]">No collections yet. Create one below.</p>
        ) : (
          <ul>
            {collections.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => void fileInto(c.id, c.title)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[var(--bg-hover)]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--bg-active)] text-sm font-semibold">
                    {c.title.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{c.title}</span>
                    <span className="block text-xs text-[var(--text-secondary)]">
                      {c.postCount} {c.postCount === 1 ? "post" : "posts"}
                      {c.isShared ? " • Shared" : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => void fileInto(null)}
          className="mt-1 w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-[var(--bg-hover)]"
        >
          Remove from collection (keep saved)
        </button>
      </div>
      <form
        className="flex items-center gap-2 border-t border-[var(--border-subtle)] px-4 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          void createAndFile();
        }}
      >
        <label htmlFor="save-new-collection" className="sr-only">
          New collection title
        </label>
        <input
          id="save-new-collection"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New collection…"
          maxLength={40}
          className="min-w-0 flex-1 rounded-lg bg-[var(--bg-input)] px-3 py-2 text-sm outline-none placeholder:text-[var(--text-muted)] focus:ring-1 focus:ring-[var(--border-strong)]"
        />
        <Button type="submit" size="sm" loading={creating} disabled={!newTitle.trim()}>
          Create
        </Button>
      </form>
    </Modal>
  );
}
