# Prism — Feature Matrix

Brand: **Prism** (fictional photo-sharing app inspired by Instagram web; not affiliated).
All media is simulated gradient cards — no external images, no uploads. Every row below is
implemented end-to-end (model → Zod → service → API → UI → seed → test/smoke) unless marked
deferred with a reason.

## Core workflows (Tier 0)

| # | Feature | Actor | Workflow | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|------------|------------|------------|------|
| 1 | Register | guest | form → validate → create user → session cookie | `POST /api/auth/register` | Auth screen | dup email/username 409, weak pw 400 | 0 |
| 2 | Login | guest | form → verify bcrypt → cookie | `POST /api/auth/login` | Auth screen | wrong pw 401, unknown user 401 | 0 |
| 3 | Logout | user | clear cookie | `POST /api/auth/logout` | Profile menu | reuse old cookie → 401 on private reads | 0 |
| 4 | Session boot | any | `GET /me` returns `{user:null}` 200 when logged out | `GET /api/auth/me` | App shell | never 401 here | 0 |
| 5 | Home feed | user | cursor-paginated posts from followed users + self, newest first | `GET /api/feed?cursor&limit` | Center feed column | empty follow graph → empty state; limit clamped 1..50 | 0 |
| 6 | Create post (single) | user | pick gradient scene + filter preset → caption → publish | `POST /api/posts` | Create modal | caption ≤2200, alt-text optional | 0 |
| 7 | Create post (carousel) | user | pick 2–4 gradient slides → publish | `POST /api/posts` | Create modal, slide dots + arrows | 1 slide = single; >4 rejected 400 | 0 |
| 8 | Like / unlike post | user | heart toggles; count updates; notification to author | `POST /api/posts/:id/like` | Post card action row | self-like allowed, no self-notification; idempotent toggle | 0 |
| 9 | Comment + reply | user | add comment; reply threads under top-level | `POST /api/posts/:id/comment`, `GET .../comments` | Post detail modal | empty body 400; reply to reply flattens to top-level | 0 |
| 10 | Save / unsave post | user | bookmark toggles; appears in Saved tab | `POST /api/posts/:id/save` | Post card + profile Saved tab | idempotent | 0 |
| 11 | Share (simulated) | user | share increments counter, toast "link copied (simulated)" | `POST /api/posts/:id/share` | Post card | counter only; no external delivery | 0 |
| 12 | Stories rail | user | horizontal avatar rail, unseen gradient ring, seen grey ring | `GET /api/stories` | Top of feed | own story first with + badge | 0 |
| 13 | Story viewer | user | full-screen viewer, progress bars, tap zones, auto-advance, marks seen | `POST /api/stories/:id/seen` | Viewer overlay | close-friends stories hidden from non-close users | 0 |
| 14 | Create story | user | pick gradient + optional close-friends audience → publish | `POST /api/stories` | Create story modal | expires in 24h (TTL index) | 0 |
| 15 | Explore grid | user | masonry-ish grid of all posts, hover shows likes/comments | `GET /api/explore` | Explore view | cursor pagination | 0 |
| 16 | Reels tab | user | vertical 9:16 simulated cards, like/comment counts, mute-style toggle | `GET /api/reels` | Reels view | simulated video = animated gradient | 0 |
| 17 | Profile page | any user | header stats, bio, tabs Posts/Saved/Liked | `GET /api/users/:username`, `.../posts` | Profile view | unknown username 404 | 0 |
| 18 | Follow / unfollow | user | follow button toggles; counts update; notification | `POST /api/users/:username/follow` | Profile + suggestions | self-follow 400; idempotent | 0 |
| 19 | Edit profile | owner | name, bio, avatar hue, link | `PATCH /api/users/me` | Settings → Edit profile | identity fields locked (strict Zod) | 0 |
| 20 | DMs list + thread | user | conversation list, open thread, send message | `GET/POST /api/conversations`, `.../messages` | Messages view | non-participant 404 (ownership hiding) | 0 |
| 21 | Notifications | user | like/comment/follow/mention list, unread badge, mark read | `GET /api/notifications`, `POST .../read` | Notifications panel | self-actions never notify self | 0 |
| 22 | Search | user | query users + hashtags; trending tags when empty | `GET /api/search?q` | Search panel + Explore | `q=".*"` escaped; min 2 chars | 0 |

## Secondary features (Tier 1)

| # | Feature | Actor | Workflow | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|------------|------------|------------|------|
| 23 | Hashtag parsing | system | `#tag` extracted from caption into `hashtags[]` | service `parseHashtags` | Caption rendering, search | dedupe, lowercase, max 30 | 1 |
| 24 | Mention parsing | system | `@user` extracted; notification if user exists | service `parseMentions` | Caption rendering | unknown handles ignored | 1 |
| 25 | Location tag | author | optional location string on post | `location` field | Post header | ≤60 chars | 1 |
| 26 | Post detail modal | user | click post → modal with comments thread | `GET /api/posts/:id` | Modal | 404 for unknown id | 1 |
| 27 | Delete own post | owner | overflow menu → delete; cascades likes/comments/saves | `DELETE /api/posts/:id` | Post overflow menu | non-owner 404 (hidden) | 1 |
| 28 | Followers/following lists | any user | modal lists with follow-back buttons | `GET /api/users/:username/followers|following` | Profile stats click | cursor pagination | 1 |
| 29 | Suggestions rail | user | right rail "Suggested for you" with reasoning labels | `GET /api/users/me/suggestions` | Right rail | excludes self + already followed | 1 |
| 30 | Close friends list | user | add/remove close friends; drives story audience | `POST/DELETE /api/users/me/close-friends/:username` | Settings + story composer | self-add 400 | 1 |
| 31 | Settings page | owner | edit profile, notifications toggles, privacy toggles, account info | `PATCH /api/users/me`, `GET /api/auth/me` | Settings view | toggles persist on user doc | 1 |
| 32 | Change password | owner | current + new password, bcrypt rehash | `POST /api/auth/change-password` | Settings → Security | wrong current 401 | 1 |
| 33 | DM new conversation | user | pick user from search/list → thread created | `POST /api/conversations` | Messages view | dedupes existing 1:1 thread | 1 |
| 34 | Story replies (simulated) | viewer | reply box in viewer → creates DM message to author | `POST /api/stories/:id/reply` | Story viewer | creates/finds conversation | 1 |
| 35 | Unread counts | user | nav badges for notifications + DMs | `GET /api/notifications`, conversations meta | Left rail badges | computed from read flags | 1 |
| 36 | Trending hashtags | system | top tags by post count | `GET /api/explore` meta | Explore header chips | empty DB → empty list | 1 |

## Creative enhancements (Tier 2 — beyond the reference product)

| # | Feature | Actor | Workflow | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|------------|------------|------------|------|
| 37 | **Filter presets** | author | 8 CSS-filter presets (Original, Vivid, Mono, Warm, Cool, Fade, Noir, Golden) applied to gradient media; live preview in composer | `filter` enum on Post/Story/Reel | Create modal + post cards | unknown filter 400 | 2 |
| 38 | **Collage posts** | author | 2×2 grid layout post type combining 4 gradient tiles | `layout: "collage"` | Create modal, feed, explore | collage requires exactly 4 slides | 2 |
| 39 | **Close-friends story audience** | author | story audience toggle: Everyone / Close friends (green ring in viewer) | `audience` on Story | Story composer + viewer | non-close viewer gets 404 on seen/reply | 2 |
| 40 | **Suggestion reasoning labels** | system | "Followed by @x", "New to Prism", "Popular in your city" derived from graph | suggestions service | Right rail + search | deterministic from seed graph | 2 |
| 41 | **Activity insights** | owner | best-posting-time chart (likes by hour-of-day from own posts), totals: posts/likes/comments/followers | `GET /api/insights` | Settings → Insights tab | zero posts → honest empty chart | 2 |
| 42 | **Alt-text field** | author | accessibility description per post, shown via aria-label + "Alt text" affordance | `altText` on Post | Create modal, post media | ≤220 chars | 2 |
| 43 | **Remix / quote-post** | user | repost another's post with own caption; original author notified; "Remixed from @x" attribution chip | `POST /api/posts/:id/remix` | Post overflow menu + composer | remix of remix points to original | 2 |
| 44 | **Mood scenes** | author | named gradient scenes (Sunset Bay, Neon District, Forest Mist…) with deterministic SVG shapes | `scene` enum on media | Composer scene picker | unknown scene 400 | 2 |

## Platform polish (Tier 3)

| # | Feature | Actor | Workflow | Data / API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|------------|------------|------------|------|
| 45 | Toasts | user | success/error feedback for every mutation | client `Toast` context | Bottom-left stack | auto-dismiss 3s | 3 |
| 46 | Skeletons | user | feed/profile/explore loading skeletons mirror geometry | client | All list views | — | 3 |
| 47 | Empty states | user | honest empty states with CTA (feed, saved, notifications, DMs) | client | All list views | — | 3 |
| 48 | Keyboard: Esc closes layers | user | modal/viewer/panels close top-down, focus restored | client | Global | — | 3 |
| 49 | Responsive rail | user | ≥1024 full rail; 768–1023 icon rail; <768 bottom bar | CSS tokens | App shell | no horizontal scroll | 3 |
| 50 | Relative time | system | "2h", "3d" timestamps | client formatter | Posts/comments/stories | future dates clamp to "now" | 3 |
| 51 | Optimistic like/save | user | instant heart/bookmark, reconciled with server response | client | Post cards | rollback on error | 3 |
| 52 | Health endpoint | ops | `GET /api/health` → `{ok:true}` | route | — | 503 when DB down | 3 |

Deferred (with reason): real photo upload (media is simulated gradients by design — no external
storage in this reference build), realtime push (polling + event seam instead), video playback
(reels are animated gradient simulations), stories highlights archive (24h TTL stories only).
