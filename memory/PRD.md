# World Sports Daily — PRD (living doc)

## Original problem
User built a wireframe for "World Sports Daily — The Front Page of Global Sports" and asked how to make it dynamic.

## Business / strategy context (from user's draft business plan)
- **Model**: DoorDash-style "menu curator." WSD shows headline + image + link only. Clicks ALWAYS open the publisher page in a new tab — full page, as published, no reframes, no rewrites, no paywall workarounds.
- **V1 acquisition**: programmatic partnerships + RSS feeds. Metadata + headline + image + link only.
- **Value prop to publishers (3 pillars)**:
  1. Their ad revenue stays with them (we don't strip it).
  2. Programmatic promotion of beats/articles by sport/region/event/keyword.
  3. V2 PaaS "partnership vehicle" for niche sports (event-driven).
- **V2 vision**: Event-driven PaaS. Reference case = Golden Trail World Series (GTWS). Pre-event banners, during-event live embeds, post-event analytics, exclusive podcasts + athlete content. Tiered access (Basic / Premium / Elite).
- **Visual reference**: TheLibertyDaily.com — three equal columns of dense headline links grouped in clusters of ~5, with 2-up featured images at top, breaking strip above, leaderboard banner ad, inline rectangle ads between groups.
- **Brand**: paper/ink editorial aesthetic, signal-red accent, monospace meta.
- **Legal**: never host article bodies; respect robots.txt; prefer RSS/API over scraping.

## Tech stack
- Frontend: React 19 (CRA + Craco), custom CSS.
- Backend: FastAPI + Motor + APScheduler + feedparser + httpx.
- DB: MongoDB.
- Hosting: Emergent preview.

## Architecture
- 20+ RSS sources mapped to 8 categories: football, basketball, soccer, running, trail, motorsports, esports, niche.
- APScheduler refresh every 20 min + manual `POST /api/news/refresh`.
- Collections: `articles` (upserted by SHA-1 of URL), `clicks` (24h rolling).
- Endpoints: `/api/news`, `/api/news/most-visited`, `/api/news/click`, `/api/news/refresh`, `/api/categories`, `/api/scores/live`.
- Live scores: TheSportsDB free tier with placeholder fallback.

## Brand assets (`/app/frontend/public/assets/`)
- `wsd-logo.png` — full cropped logo.
- `wsd-globe.png` — globe only (top half).
- `wsd-wordmark.png` — "World Sports Daily" wordmark (bottom half).
- All applied with `mix-blend-mode: multiply` so the white plate disappears into the paper.

## Front-end layout (current)
- **Masthead**: edition strap top-left (no frame), centered globe + wordmark (gap 6px), one-line italic tagline below.
- **Live ticker** (TheSportsDB scores, looping marquee).
- **Breaking strip** (always-global front-page; top 10 links with some in signal red).
- **Top leaderboard ad** (728×90 — `Google AdSense` placeholder).
- **Featured 2-up** (large image cards from global front-page).
- **Tabs** (All / Football / Basketball NEW / Soccer / Running / Trail / Motorsports / Esports / Niche Rising).
- **GTWS panel** (renders only when Trail tab active): 2026 race calendar (10 races scraped from goldentrailseries.com) + 3 athletes to watch + YouTube live CTA + inline rectangle ad.
- **Stream head** ("Live Stream / [Sport] Stream · Updated every 20 min · click any headline to open the source page").
- **3-column dense story grid** — articles round-robined across columns, grouped in clusters of ~5, with 300×250 medium-rectangle ads inserted after groups 1 and 3 (mixed Google / Microsoft tags).
- **Bottom billboard ad** (970×250 — `Microsoft Advertising` placeholder).
- **Footer**: "Become an AdPartner" button + "Pull latest" refresh button.

## AdPartner view
- Toggled by footer button. Renders hero "Become an AdPartner.", 3 pillar cards (`pillar-traffic`, `pillar-promote`, `pillar-paas`), and CTA email `WSD.AdPartner@worldsportdaily.com` styled with a yellow dot separator for legibility.

## Ad slot system (`<AdSlot size=... network=... />`)
- IAB-standard sizes: leaderboard 728×90, rectangle 300×250, halfpage 300×600, billboard 970×250.
- Placeholder shells today — ready to swap in Google AdSense / Microsoft Audience Ads script tags + ad unit IDs.

## What's implemented
- Full RSS ingestion + scheduler + endpoints.
- Click tracking + Most Visited 24h ranking.
- Liberty-Daily-style 3-column dense layout with breaking strip + featured 2-up.
- IAB-sized ad slot placeholders across the page.
- GTWS Trail tab POC powered by scraped 2026 race calendar.
- "Become an AdPartner" page with 3 value-prop pillars + contact email.
- Custom favicon + page title.
- Tested: 16/16 backend pytest pass; frontend Playwright e2e 100%; zero console errors.

## Backlog
- **P1**: AI re-classifier (Emergent Claude Haiku) — re-tag articles from catch-all feeds (BBC Sport "Other", Guardian Sport) into correct sport. Optionally generate one-line "Why it matters" blurbs.
- **P1**: Wire real Google AdSense + Microsoft Audience Ads (replace AdSlot shells with publisher tags + IDs).
- **P1**: Backend `/api/featured-events` endpoint so GTWS panel (and future event POCs) is data-driven instead of static.
- **P2**: Backend GTWS scraper (cron job that re-pulls calendar weekly so dates stay current).
- **P2**: Search bar, infinite scroll, per-source logo chips.
- **P2**: Visitor-level click dedupe; clamp `/api/news` `limit` param.
- **P2**: Migrate FastAPI on_event → lifespan context manager.
- **P2**: Split App.js into `/components/{AdSlot,StoryLink,GTWSPanel,AdPartnerView}.jsx` once it crosses ~500 lines.
- **P3**: AdPartner program backend — programmatic event submission, tiered dashboards (V2 PaaS POC).
- **P3**: AdSense + Microsoft Ads policy compliance review (ADA alt-text, no ads near sensitive content, etc.).

## Next tasks
- User direction. Most likely next stops: real ad tags wired in (after Google/Microsoft accounts created), AI re-classifier for cleaner Niche tab, or expanding the AdPartner flow into a real signup form.
