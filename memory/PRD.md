# World Sports Daily — PRD

## Original Problem Statement
User built a baseline HTML wireframe for a sports news aggregator called "World Sports Daily — The Front Page of Global Sports." They asked how to evolve it into a dynamic site.

## User Choices (Jan 2026 session)
- **News source**: AI/RSS bots collect article essentials (headline, link, image), persisted to DB → drives UI.
- **Live scores ticker**: Free public APIs (TheSportsDB).
- **Tabs**: All functional.
- **Stack**: Default — React + FastAPI + MongoDB.
- **Extras**: "Most Visited 24h" tracking + public read-only site (no auth).

## Architecture
- **Frontend** (`/app/frontend/src/App.js`, `App.css`): Single-page React app. Editorial newspaper aesthetic (Bebas Neue + Newsreader + DM Mono, paper/ink/signal-red/lane-yellow palette). Three-column layout: Most Visited sidebar, main stream with ranked story cards, Right Now sidebar + sources widget. Live ticker, 9 tabs, refresh button.
- **Backend** (`/app/backend/server.py`):
  - 20+ RSS sources mapped to 8 categories (football, basketball, soccer, running, trail, motorsports, esports, niche).
  - APScheduler refreshes all feeds every 20 minutes.
  - MongoDB collections: `articles` (upserted by stable SHA-1 of URL), `clicks` (24h rolling).
  - Endpoints: `/api/news`, `/api/news/most-visited`, `/api/news/click`, `/api/news/refresh`, `/api/categories`, `/api/scores/live`.
  - Live scores from TheSportsDB free tier with graceful placeholder fallback when no matches are live.

## User Personas
- **Casual sports fan**: Scans world headlines in seconds, jumps to publisher.
- **Multi-sport enthusiast**: Switches tabs across NFL/NBA/soccer/running/trail/F1/esports.

## Core Requirements (static)
1. Aggregate headlines from real publishers across multiple sports.
2. Display with rank, headline, source, image, timestamp.
3. Categorise by sport, filterable via tabs.
4. Track "Most Visited 24h" anonymously.
5. Auto-refresh in background; manual refresh available.
6. Live scores ticker.

## Implemented (Jan 2026)
- ✅ RSS ingestion pipeline (20 sources, 8 categories) — initial pull ~100–200 articles.
- ✅ APScheduler 20-min refresh + manual `/api/news/refresh`.
- ✅ Full React UI matching wireframe with bold editorial styling.
- ✅ All 9 tabs functional with real data.
- ✅ Click tracking & Most Visited 24h ranking.
- ✅ Live ticker with TheSportsDB + fallback.
- ✅ Skeleton loading states, empty states, refresh button.
- ✅ Tested: 16/16 backend pytest pass; frontend Playwright happy-path pass.

## Backlog / Future
- **P1**: AI-powered category re-classification using Emergent LLM (Claude Haiku) for ambiguous articles; AI-generated "Why this matters" blurbs.
- **P1**: Real live scores when matches are running (currently placeholder fallback when SportsDB is empty).
- **P2**: Per-source logo chips in story cards.
- **P2**: Search bar, infinite scroll, hashtag filters.
- **P2**: Migrate FastAPI `on_event` → lifespan context manager (deprecation cleanup).
- **P2**: Visitor-level click dedupe (currently IP+date hashed but not unique-indexed).
- **P3**: Email digest / newsletter (SendGrid) — currently deferred per user.
- **P3**: Admin CMS to pin or feature stories — currently deferred.

## Next Tasks
- Awaiting user feedback before further iteration.
