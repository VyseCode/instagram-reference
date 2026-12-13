# Prism — Instagram-inspired reference clone

**Prism** is an independent reference implementation inspired by Instagram web, built for learning. It is **not affiliated with or endorsed by Instagram or Meta**. The brand, logo mark, people, and all data are fictional; media is simulated gradient art (no copied photos, logos, or assets).

A deep, scalable photo-sharing app: auth, feed, stories, explore, reels (simulated), likes/comments/saves, profiles/follow, DMs, notifications, search, and settings — with a modular-monolith Next.js 16 + MongoDB architecture.

## Features

### Core
- **Auth** — register/login/logout with bcryptjs (cost 12) + `jose` JWT in an httpOnly cookie; `GET /api/auth/me` returns `{user:null}` (200) when logged out; change password.
- **Home feed** — cursor-paginated posts from followed users + self, stories rail on top, infinite scroll, optimistic like/save with rollback.
- **Posts** — single photo, carousel (2–4 slides with dots/arrows), collage (2×2), and reel types; caption with `#hashtag`/`@mention` parsing, location tag, alt text; like/unlike, comment + threaded replies, save/unsave, simulated share counter, owner delete (ownership-hiding 404 for non-owners).
- **Stories** — create simulated stories (24h TTL), viewer with progress segments, tap zones, auto-advance, seen tracking, story replies that land as DMs.
- **Explore** — grid of all non-reel posts with hover like/comment counts and trending hashtag chips.
- **Reels** — vertical 9:16 simulated cards with animated gradient pan, like/comment counts.
- **Profiles** — header stats, bio/link, Posts/Saved/Liked tabs (Saved/Liked owner-only), followers/following lists, follow/unfollow, Message button, edit profile.
- **DMs** — conversation list with unread badges, 1:1 threads (deduped), send/read receipts, new-conversation search; non-participants get 404.
- **Notifications** — like/comment/follow/mention/remix/story-reply feed with unread dot, mark-all-read, deep links to posts/profiles.
- **Search** — users + hashtags (regex-escaped, min 2 chars), trending tags when empty.
- **Settings** — edit profile (name/bio/link/avatar hue), notification toggles, privacy toggle, security (change password), close friends management.

### Creative enhancements
1. **CSS-filter presets** — 8 presets (Original, Vivid, Mono, Warm, Cool, Fade, Noir, Golden) applied to gradient media with live preview in the composer.
2. **Collage posts** — 2×2 grid layout combining 4 gradient tiles as one post.
3. **Close-friends story audience** — per-story audience toggle (Everyone / Close friends) with green ring + badge; non-close viewers get 404 on seen/reply.
4. **Suggestion reasoning labels** — "Followed by @x", "Popular on Prism", "New to Prism" derived from the follow graph.
5. **Activity insights** — totals (posts/likes/comments/shares/followers) plus a likes-by-hour-of-day chart with best-posting-time callout and top posts.
6. **Alt-text field** — accessibility description per post, rendered as `aria-label` and a visible "Alt text" line.
7. **Remix / quote-post** — repost another user's post with your own caption; "Remixed from @x" attribution chip; original author notified.
8. **Mood scenes** — 10 named gradient scenes (Sunset Bay, Neon District, Forest Mist…) with deterministic SVG shapes.

## Scalability notes

- **Modular monolith**: thin routes (`app/api/**`) → services own logic + authorization (`lib/services/*`) → Mongoose models with indexes matching real queries. UI never imports models; routes never query Mongo directly.
- **Cursor pagination** everywhere (opaque base64 `{createdAt,_id}`), server-clamped limits (1–50), `limit+1` lookahead for `nextCursor`.
- **Lean + batched hydration**: `.lean()` + projections, one `$in` query per relation, `Map` lookups — constant query count as data grows (≤5/request).
- **Atomic counters** (`$inc`) for like/comment/share/follower/post counts; denormalized counts refreshed by owning services.
- **Stateless auth**: JWT in httpOnly cookie, no server session store; pooled Mongo connection cached on `globalThis`.
- **Event seam**: services `publish()` domain events (`lib/events.ts`) — currently a logged no-op; a future SSE/WebSocket gateway subscribes without touching services/routes.
- **Production swaps**: real object storage behind the scene/media seam, real email/push adapters behind `publish()`, rate limiting at the edge, Atlas/sharding by changing `lib/db.ts` only.

## Setup

Prerequisites: Node 20+, local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # adjust JWT_SECRET for anything beyond local dev
npm run seed                 # idempotent — safe to re-run
npm run dev                  # http://127.0.0.1:4005
# or production:
npm run build && npm run start
```

## Environment

| Variable | Required | Example | Purpose |
|---|---|---|---|
| `MONGODB_URI` | yes | `mongodb://127.0.0.1:27017/instagram_ref` | Mongo connection string (own `<slug>_ref` DB) |
| `JWT_SECRET` | yes | `dev-only-secret-change-me-before-deploying` | HS256 signing secret (≥16 chars; use ≥32 in prod) |
| `PORT` | no | `4005` | Assigned port for this clone |

`.env.example` is committed; `.env.local` is git-ignored and must never be committed.

## Demo accounts

All seeded users share password `Demo1234!` (bcrypt-hashed in DB). Start with:

| Email | Password | Role | Try first |
|---|---|---|---|
| `maya.frames@example.test` | `Demo1234!` | Demo owner (rich graph, saved/liked tabs, close friends, insights) | Home feed → open a story → check Insights in Settings |
| `sofia.wanders@example.test` | `Demo1234!` | Creator with close-friends story | Profile → followers; send her a DM |
| `omar.lens@example.test` | `Demo1234!` | Street photographer | Explore → open a carousel post |

Seed counts (verified by running `npm run seed` twice): **18 users, 49 posts, 156 comments, 376 likes, 26 saves, 111 follows, 18 stories, 6 notifications, 4 conversations, 11 messages** (plus runtime-created rows from smoke tests).

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run seed   # counts printed
npm run seed   # identical counts — idempotence proof
PORT=4005 npm run start &
BASE_URL=http://127.0.0.1:4005 npm run smoke
```

## API

Envelope: success `{ok:true, data, meta?}`, failure `{ok:false, error:{code,message,details?}}`. Auth via httpOnly `prism_session` cookie unless noted.

| Method | Path | Auth | Summary |
|---|---|---|---|
| GET | `/api/health` | no | `{status:"ok"}` or 503 |
| POST | `/api/auth/register` | no | Create account → 201 + cookie (409 dup, 400 weak) |
| POST | `/api/auth/login` | no | Verify → cookie (401 wrong creds) |
| POST | `/api/auth/logout` | cookie | Clear cookie |
| GET | `/api/auth/me` | optional | `{user}` + unread counts, or `{user:null}` 200 |
| POST | `/api/auth/change-password` | yes | Current + new password |
| GET | `/api/feed?cursor&limit` | yes | Followed+self posts, cursor page |
| GET | `/api/explore?cursor&limit` | yes | All non-reel posts + trending tags |
| GET | `/api/reels?cursor&limit` | yes | Reel posts only |
| POST | `/api/posts` | yes | Create photo/carousel/collage/reel (Zod-validated) |
| GET | `/api/posts/:id` | yes | Post detail (404 unknown) |
| DELETE | `/api/posts/:id` | owner | Delete + cascade (non-owner 404) |
| POST | `/api/posts/:id/like` | yes | Toggle like → `{liked, likeCount}` |
| POST | `/api/posts/:id/save` | yes | Toggle save → `{saved}` |
| POST | `/api/posts/:id/share` | yes | Increment share counter (simulated) |
| POST | `/api/posts/:id/remix` | yes | Remix with caption → 201 |
| POST | `/api/posts/:id/comment` | yes | Comment/reply → 201 |
| GET | `/api/posts/:id/comments` | yes | Threaded comments, cursor page |
| GET/POST | `/api/stories` | yes | Grouped active stories / create story |
| POST | `/api/stories/:id/seen` | yes | Mark seen (404 if not visible) |
| POST | `/api/stories/:id/reply` | yes | Reply → DM to author |
| GET | `/api/users/:username` | yes | Profile + isFollowing (404 unknown) |
| GET | `/api/users/:username/posts?tab` | yes | posts/saved/liked tabs |
| POST | `/api/users/:username/follow` | yes | Toggle follow (self 400) |
| GET | `/api/users/:username/followers\|following` | yes | Paginated lists |
| GET | `/api/users/me/suggestions` | yes | Suggestions with reason labels |
| GET | `/api/users/me/saved\|liked` | yes | Own saved/liked posts |
| GET/POST | `/api/users/me/close-friends[/:username]` | yes | List / toggle close friend |
| PATCH | `/api/users/me` | yes | Edit profile/prefs (identity fields locked) |
| GET/POST | `/api/conversations` | yes | List / get-or-create 1:1 thread |
| GET/POST | `/api/conversations/:id/messages` | participant | Read (marks read) / send (non-participant 404) |
| GET | `/api/notifications` | yes | Notification feed, cursor page |
| POST | `/api/notifications/read` | yes | Mark all read |
| GET | `/api/search?q&limit` | yes | Users + hashtags (escaped) |
| GET | `/api/insights` | yes | Own totals + likes-by-hour chart |

## Simulation boundary

- **Real**: auth (bcrypt + JWT cookie), authorization (ownership-hiding 404s), CRUD, pagination, counters, search, notifications, DMs — all persisted in MongoDB.
- **Simulated**: media (deterministic gradient/SVG scenes — no uploads, no external storage), reels (animated gradient pan, no video), share ("link copied (simulated)"), story replies delivered as real DM rows, report action (toast only). Each simulated surface is labeled in the UI.
- **Seam**: `lib/scenes.ts` (media), `lib/events.ts#publish` (realtime), services own all rules so real adapters drop in without route changes.

## Known limitations

- No real photo/video upload or playback — media is simulated gradients by design.
- No realtime push — clients fetch on navigation/interaction; `publish()` is the seam for a future gateway.
- No stories highlights archive (24h TTL only), no group DMs, no email verification/password reset flow.
- Private accounts are a flag + label; follow approval workflow is not modeled.
- Single-instance local MongoDB; no rate limiting beyond input clamps (add at edge in production).
