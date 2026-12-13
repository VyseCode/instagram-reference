"use client";

import { useState } from "react";
import { api } from "@/components/api";
import { Avatar, Button, Field, IconButton, Modal, inputClass, useToast } from "@/components/ui/primitives";
import { FILTERS, FilteredScene, SCENE_LIST } from "@/components/MediaCard";
import { SCENE_GRADIENTS } from "@/lib/scenes";
import { CloseIcon } from "@/components/icons";
import type { MeUser } from "@/components/types";

type PostKind = "photo" | "carousel" | "collage" | "reel";

export function CreatePostModal({
  open,
  onClose,
  me,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  me: MeUser;
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [kind, setKind] = useState<PostKind>("photo");
  const [slides, setSlides] = useState<string[]>(["sunset-bay"]);
  const [filter, setFilter] = useState("original");
  const [caption, setCaption] = useState("");
  const [altText, setAltText] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);

  const maxSlides = kind === "photo" || kind === "reel" ? 1 : kind === "collage" ? 4 : 4;
  const minSlides = kind === "carousel" ? 2 : kind === "collage" ? 4 : 1;

  function setKindAndFix(next: PostKind) {
    setKind(next);
    setSlides((prev) => {
      const target = next === "photo" || next === "reel" ? 1 : next === "collage" ? 4 : Math.max(2, prev.length);
      const out = [...prev];
      while (out.length < target) out.push(SCENE_LIST[out.length % SCENE_LIST.length]);
      return out.slice(0, target);
    });
  }

  function pickScene(index: number, scene: string) {
    setSlides((prev) => prev.map((s, i) => (i === index ? scene : s)));
  }

  function addSlide() {
    if (slides.length >= 4) return;
    setSlides([...slides, SCENE_LIST[slides.length % SCENE_LIST.length]]);
  }

  function removeSlide(index: number) {
    if (slides.length <= minSlides) return;
    setSlides(slides.filter((_, i) => i !== index));
  }

  async function publish() {
    setBusy(true);
    try {
      await api("/api/posts", {
        method: "POST",
        body: JSON.stringify({
          type: kind,
          slides: slides.map((scene) => ({ scene })),
          filter,
          caption: caption.trim(),
          altText: altText.trim(),
          location: location.trim(),
        }),
      });
      toast("Post published");
      setCaption("");
      setAltText("");
      setLocation("");
      onCreated();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not publish post.", "error");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <Modal open onClose={onClose} label="Create new post" wide>
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 className="text-base font-semibold">Create new post</h2>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon size={20} />
        </IconButton>
      </div>
      <div className="prism-scroll grid max-h-[78vh] overflow-y-auto md:grid-cols-[1.2fr_1fr]">
        <div className="p-4">
          <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Post type">
            {(["photo", "carousel", "collage", "reel"] as PostKind[]).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => setKindAndFix(k)}
                className={`rounded-full px-3 py-1.5 text-[13px] font-semibold capitalize ${
                  kind === k ? "bg-[var(--text-primary)] text-white" : "bg-[var(--bg-active)] hover:bg-[var(--border-subtle)]"
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          {kind === "collage" ? (
            <div className="grid grid-cols-2 gap-1 overflow-hidden rounded-lg">
              {slides.map((scene, i) => (
                <FilteredScene key={i} scene={scene} filter={filter} className="aspect-square w-full" />
              ))}
            </div>
          ) : (
            <FilteredScene scene={slides[0]} filter={filter} className="aspect-square w-full overflow-hidden rounded-lg" />
          )}

          <p className="mb-2 mt-4 text-sm font-semibold">Scene {slides.length > 1 ? "(per slide)" : ""}</p>
          <div className="flex flex-col gap-3">
            {slides.map((scene, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-xs font-medium text-[var(--text-secondary)]">Slide {i + 1}</span>
                <div className="prism-no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
                  {SCENE_LIST.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => pickScene(i, s)}
                      aria-label={`Use ${SCENE_GRADIENTS[s].label} scene`}
                      aria-pressed={scene === s}
                      className={`h-11 w-11 shrink-0 overflow-hidden rounded-md ring-2 ${scene === s ? "ring-[var(--accent)]" : "ring-transparent hover:ring-[var(--border-strong)]"}`}
                    >
                      <FilteredScene scene={s} filter={filter} className="h-full w-full" />
                    </button>
                  ))}
                </div>
                {slides.length > minSlides ? (
                  <button type="button" onClick={() => removeSlide(i)} className="text-xs font-semibold text-[var(--danger)] hover:opacity-70">
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          {kind === "carousel" && slides.length < maxSlides ? (
            <button type="button" onClick={addSlide} className="mt-2 text-sm font-semibold text-[var(--accent)] hover:text-[var(--accent-hover)]">
              + Add slide ({slides.length}/4)
            </button>
          ) : null}

          <p className="mb-2 mt-4 text-sm font-semibold">Filter preset</p>
          <div className="prism-no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {FILTERS.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => setFilter(f.name)}
                aria-pressed={filter === f.name}
                className="flex w-[72px] shrink-0 flex-col items-center gap-1"
              >
                <span className={`h-16 w-16 overflow-hidden rounded-md ring-2 ${filter === f.name ? "ring-[var(--accent)]" : "ring-transparent"}`}>
                  <FilteredScene scene={slides[0]} filter={f.name} className="h-full w-full" />
                </span>
                <span className="text-xs font-medium">{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-[var(--border-subtle)] p-4 md:border-l md:border-t-0">
          <div className="flex items-center gap-3">
            <Avatar user={me} size={32} />
            <span className="text-sm font-semibold">{me.username}</span>
          </div>
          <Field label="Caption" htmlFor="create-caption" hint={`${caption.length}/2200 — #hashtags and @mentions are parsed automatically`}>
            <textarea
              id="create-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={5}
              maxLength={2200}
              placeholder="Write a caption…"
              className={`${inputClass} resize-none`}
            />
          </Field>
          <Field label="Location" htmlFor="create-location">
            <input id="create-location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={60} placeholder="Add location" className={inputClass} />
          </Field>
          <Field label="Alt text" htmlFor="create-alt" hint="Describe the media for screen readers (optional)">
            <input id="create-alt" value={altText} onChange={(e) => setAltText(e.target.value)} maxLength={220} placeholder="Describe this photo…" className={inputClass} />
          </Field>
          <div className="mt-auto flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void publish()} loading={busy}>
              Share
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function CreateStoryModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [scene, setScene] = useState("sunset-bay");
  const [filter, setFilter] = useState("original");
  const [caption, setCaption] = useState("");
  const [audience, setAudience] = useState<"everyone" | "close">("everyone");
  const [busy, setBusy] = useState(false);

  async function publish() {
    setBusy(true);
    try {
      await api("/api/stories", {
        method: "POST",
        body: JSON.stringify({ scene, filter, caption: caption.trim(), audience }),
      });
      toast(audience === "close" ? "Story shared with close friends" : "Story published");
      setCaption("");
      onCreated();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not publish story.", "error");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <Modal open onClose={onClose} label="Create story">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 className="text-base font-semibold">Your story</h2>
        <IconButton label="Close" onClick={onClose}>
          <CloseIcon size={20} />
        </IconButton>
      </div>
      <div className="prism-scroll max-h-[78vh] overflow-y-auto p-4">
        <div className="relative mx-auto aspect-[9/14] max-w-[280px] overflow-hidden rounded-xl">
          <FilteredScene scene={scene} filter={filter} className="h-full w-full" />
          {caption ? (
            <p className="absolute inset-x-0 bottom-16 px-4 text-center text-lg font-semibold text-white drop-shadow">{caption}</p>
          ) : null}
        </div>

        <p className="mb-2 mt-4 text-sm font-semibold">Scene</p>
        <div className="prism-no-scrollbar flex gap-1.5 overflow-x-auto">
          {SCENE_LIST.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScene(s)}
              aria-label={`Use ${SCENE_GRADIENTS[s].label} scene`}
              aria-pressed={scene === s}
              className={`h-12 w-12 shrink-0 overflow-hidden rounded-md ring-2 ${scene === s ? "ring-[var(--accent)]" : "ring-transparent"}`}
            >
              <FilteredScene scene={s} filter={filter} className="h-full w-full" />
            </button>
          ))}
        </div>

        <p className="mb-2 mt-4 text-sm font-semibold">Filter</p>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.name}
              type="button"
              onClick={() => setFilter(f.name)}
              aria-pressed={filter === f.name}
              className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${filter === f.name ? "bg-[var(--text-primary)] text-white" : "bg-[var(--bg-active)]"}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <Field label="Caption" htmlFor="story-caption">
            <input id="story-caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={120} placeholder="Add a caption…" className={inputClass} />
          </Field>
        </div>

        <p className="mb-2 mt-4 text-sm font-semibold">Audience</p>
        <div className="flex gap-2" role="radiogroup" aria-label="Story audience">
          <button
            type="button"
            role="radio"
            aria-checked={audience === "everyone"}
            onClick={() => setAudience("everyone")}
            className={`flex-1 rounded-lg border px-3 py-2.5 text-sm font-semibold ${audience === "everyone" ? "border-[var(--text-primary)] bg-[var(--bg-hover)]" : "border-[var(--border-subtle)]"}`}
          >
            Everyone
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={audience === "close"}
            onClick={() => setAudience("close")}
            className={`flex-1 rounded-lg border px-3 py-2.5 text-sm font-semibold ${audience === "close" ? "border-[var(--success)] bg-green-50 text-green-700" : "border-[var(--border-subtle)]"}`}
          >
            Close friends
          </button>
        </div>
        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          {audience === "close"
            ? "Only people on your close friends list will see this story."
            : "All your followers can see this story for 24 hours."}
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void publish()} loading={busy}>
            Share to story
          </Button>
        </div>
      </div>
    </Modal>
  );
}
