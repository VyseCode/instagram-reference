# Prism — Design Anatomy (Instagram-web-inspired)

Fictional brand **Prism**. Layout mirrors Instagram web anatomy with original CSS-var tokens,
inline SVG icons (24px grid, 2px stroke, rounded caps), and fictional data only. No copied
logos or assets.

## Anatomy

- **Left nav rail** (fixed, owns no scroll): logo wordmark at top; nav items Home, Search,
  Explore, Reels, Messages, Notifications, Create, Profile, More. Width 244px ≥1024px;
  icon-only 72px at 768–1023px; bottom bar <768px. Active item = bold label + filled icon.
  Unread badges (notifications, DMs) as small red pills on the icon.
- **Center column** (scrolls): max-width 630px feed column. Stories rail on top (horizontal
  scroll, hidden scrollbar), then post cards separated by hairline dividers (Instagram web
  uses border-bottom between posts, not cards).
- **Right rail** (≥1024px only, 320px): current-user row (avatar, username, name, Switch),
  "Suggested for you" list with reasoning labels, footer micro-links + copyright line.
- **Overlays**: post detail modal (media left 60%, comments right 40% on desktop; stacked on
  mobile), story viewer (centered 9:16-ish panel with progress segments), create modal,
  notifications/search slide-over panels anchored to the rail, settings as a centered column
  with its own left sub-nav.
- **Z-order**: rail panels (40) < modals (50) < story viewer (60) < toasts (70).

## Dimensions (measured from reference product conventions)

- Rail 244px / icon rail 72px; right rail 320px; feed column 630px max.
- Post media: square (1:1) in feed; carousel slides square with dot indicators + arrows.
- Avatar sizes: 24 (comments), 32 (rows), 44 (post header), 56 (stories), 150 (profile).
- Story ring: 3px gradient ring (unseen), 2px grey ring (seen), green ring (close friends).
- Spacing scale: 4px base — 4/8/12/16/20/24/32. Post card padding 0; action row 12px top.
- Header row height 56px; nav item height 48px with 12px gaps.

## Typography

System sans stack (`-apple-system, "Segoe UI", Roboto, Helvetica, Arial`). Sizes: 14px body,
12px secondary/meta, 16px headings, 20px profile stats numbers. Weights 400/600/700 only.
Username = 600; captions 400 with username 600 prefix; meta text `#737373`-equivalent token.

## Color (light theme, tokenized in `app/globals.css`)

- `--bg-app: #ffffff`, `--bg-hover: #f5f5f5`, `--bg-active: #efefef`, `--bg-input: #efefef`
- `--text-primary: #262626`, `--text-secondary: #737373`, `--text-muted: #8e8e8e`
- `--border-subtle: #dbdbdb`, `--border-strong: #a8a8a8`
- `--accent: #0095f6` (primary buttons/links), `--accent-hover: #1877f2`-family darker step
- `--danger: #ed4956` (like fill, errors), `--success: #2ecc71`-family for close-friends ring
- Story gradient ring: `#feda75 → #fa7e1e → #d62976 → #962fbf → #4f5bd5` (generic rainbow
  gradient, drawn as CSS conic/linear gradient — not a copied asset).
- Separation mechanism: hairline borders + white surfaces (no shadows except modals/menus).

## Iconography

Inline SVG set in `components/icons.tsx`: home, search, compass, reels (clapper), messenger
(paper plane in bubble), heart (outline/filled), comment (bubble), share (plane), bookmark
(outline/filled), plus-square, more (dots), close (×), chevrons, settings gear, verified-ish
badge (generic starburst), location pin, grid, tagged-person. Stroke 2px, `currentColor`.
No emoji as UI icons anywhere; emoji only inside fictional caption/comment content.

## Radius / shadow

- Inputs/buttons: 8px; post media: 4px (Instagram web) — Prism uses 8px for a slightly softer
  fictional-brand feel; modals 12px; pills full radius.
- Shadows: menus/modals only (`0 4px 24px rgba(0,0,0,.15)` token).

## Motion

120–200ms ease-out on opacity/transform/background. Story progress bars linear 5s per segment.
Like button: scale pop 150ms. `prefers-reduced-motion` collapses animation to instant.

## Responsive

- ≥1024px: full rail + right rail.
- 768–1023px: icon rail, no right rail (suggestions move into feed end / profile).
- <768px: top bar (logo + icons), bottom nav bar, single column, touch targets ≥40px.
