# World Sports Daily — PRD (living doc)

## Original problem
User built an HTML wireframe for a sports news aggregator ("World Sports Daily — The Front Page of Global Sports") and asked how to turn it into a dynamic site.

## Business / strategy context (from user-shared draft business plan, Oct 2025)
- **Model**: DoorDash-style "menu curator." WSD shows headline + link + image + publisher only; click ALWAYS opens the publisher's own page in a new tab. No reframing, no scraping of article body, no paywall workarounds.
- **V1 acquisition (current)**: programmatic partnerships, RSS feeds, metadata + headline + image + link only. Vendor-agnostic; today we run our own feedparser ingest.
- **Value prop to publishers**:
  1. We never strip their ad revenue — clicks go to their page.
  2. SEO-style promotion: we can amplify chosen articles/publishers by criteria.
  3. V2 PaaS partnership vehicle for niche sports (event-driven).
- **V2 vision (future)**: Event-driven PaaS centred on games/contests/matches. Reference case = Golden Trail World Series (GTWS) — currently thousands of YT views per race, no real economics. PaaS would: pre-event banners, during-event live embeds, post-event analytics, exclusive podcasts/athlete videos, cross-event marketing. Tiered access (Basic / Premium / Elite).
- **Brand voice**: simplicity, quantity, fast, editorial — newspaper aesthetic.
- **Legal stance**: avoid copyright risk by NEVER hosting article bodies; respect robots.txt, prefer RSS/API/partner consent over scraping.

## User personas
- Casual fan (skims global headlines in seconds, click-through to publisher).
- Multi-sport enthusiast (jumps NFL → NBA → soccer → trail → F1 → esports).
- (V2) Niche-sport organisers + sponsors (e.g. GTWS, Salomon).

## Tech stack
- Frontend: React 19 (CRA + Craco), Tailwind utilities, custom CSS.
- Backend: FastAPI + Motor + APScheduler + feedparser + httpx.
- DB: MongoDB (note: user mentioned MySQL in plan; we're using platform-default Mongo for V1 — functionally equivalent for current schema).
- Hosting: Emergent preview.

## Architecture
- 20+ RSS sources mapped to 8 categories (football, basketball, soccer, running, trail, motorsports, esports, niche).
- APScheduler refresh every 20 min, plus manual `POST /api/news/refresh`.
- Collections: `articles` (upserted by SHA-1 of URL), `clicks` (24h rolling).
- Endpoints: `/api/news`, `/api/news/most-visited`, `/api/news/click`, `/api/news/refresh`, `/api/categories`, `/api/scores/live`.
- Live scores: TheSportsDB free tier with placeholder fallback when no live matches.

## Brand assets (in `/app/frontend/public/assets/`)
- `wsd-logo.png` — original cropped logo (date strip removed).
- `wsd-globe.png` — top half of logo (globe only).
- `wsd-wordmark.png` — bottom half (the blue "World Sports Daily" wordmark).
- Logo is integrated into masthead with `mix-blend-mode: multiply` so its white plate disappears into the paper background. Globe + wordmark stacked with a small overlap (currently -8px) so the title just barely tucks under the globe.

## Visual system
- Palette: paper `#f4efe6`, ink `#0b0b0c`, signal red `#ff3024`, lane yellow `#ffd23b`.
- Type: Bebas Neue (display), Newsreader (serif body), DM Mono (meta/tags).
- Masthead: edition strap top-left (no frame), centered globe + wordmark, italic tagline centered on one line below.
- Three-column layout: Most Visited 24h sidebar / main stream with ranked story cards / Right Now sidebar + Sources widget.
- Live ticker between masthead and tabs.

## What's implemented (current build, Jan 2026)
- Full RSS ingestion + scheduler + endpoints.
- Click tracking + Most Visited 24h ranking.
- React UI: masthead with logo lockup, live ticker, 9 tabs, story stream with featured + ranks + thumbnails, sidebars, ad slots, refresh button, footer.
- Custom favicon and browser title.
- Tested: 16/16 backend pytest pass, frontend Playwright clean, no console errors.

## Backlog
- **P1**: AI re-classifier (Emergent Claude Haiku) to fix mis-tagged articles + "Why it matters" snippets.
- **P1**: Real live scores when matches are running.
- **P1**: Trail Running tab as the first GTWS POC — richer layout with upcoming races, athlete spotlight, embedded YouTube live links.
- **P1**: "Partner with us" landing page for publisher outreach (the 3 value-prop pillars).
- **P2**: Search, infinite scroll, per-source logo chips, visitor-level click dedupe.
- **P2**: Lifespan migration (FastAPI deprecation cleanup), clamp `limit` on /api/news.
- **P3**: Content Partner Program — programmatic event submission, tiered dashboards (V2 PaaS POC).
- **P3**: Ad-network integration (Google AdSense + Microsoft Advertising) when ready for monetisation.

## Next tasks
- Awaiting user direction. Likely next stops: GTWS POC trail tab, Partner page, or AI re-classifier.
