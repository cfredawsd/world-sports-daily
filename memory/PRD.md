# World Sports Daily — PRD (living doc)

## Original problem
Wireframe → dynamic sports news aggregator, DoorDash-style menu curator.

## Business / strategy context (from user's draft business plan)
- **Model**: WSD curates global sports headlines and sends readers to the publisher's full page. No reframes, no rewrites, no paywall workarounds.
- **V1 acquisition**: programmatic partnerships + RSS feeds. Metadata + headline + image + link only.
- **3 value-prop pillars for publishers/AdPartners**:
  1. Ad revenue stays with you.
  2. Programmatic promotion of beats/articles by sport/region/event/keyword.
  3. V2 PaaS "partnership vehicle" for niche sports (event-driven).
- **V2 vision**: Event-driven PaaS. Reference case = Golden Trail World Series (GTWS).
- **Visual reference**: TheLibertyDaily.com — 3 dense columns of pure headlines, breaking strip + 2-up featured + ad slots.
- **Brand**: editorial paper/ink aesthetic, signal-red accent, monospace meta, Bebas + Newsreader + DM Mono.
- **Legal**: never host article bodies, respect robots.txt, prefer RSS/API.

## Tech stack
- React 19 (CRA + Craco) · FastAPI + Motor + APScheduler + feedparser + httpx · MongoDB · Emergent hosting.

## Backend
- 20+ RSS sources mapped to 8 categories: football, basketball, soccer, running, trail, motorsports, esports, niche.
- APScheduler refresh every 20 min + manual `POST /api/news/refresh`.
- Endpoints:
  - `GET /api/news?category=&q=&limit=` — `q` is regex-escaped, case-insensitive substring on headline (added iter 3). `limit` clamped to 200.
  - `GET /api/news/most-visited`, `POST /api/news/click`, `POST /api/news/refresh`, `GET /api/categories`, `GET /api/scores/live`.
- Click tracking + Most Visited 24h.
- Live scores via TheSportsDB with placeholder fallback.

## Brand assets (`/app/frontend/public/assets/`)
- `wsd-globe.png` + `wsd-wordmark.png` — split halves of the original logo, rendered with `mix-blend-mode: multiply` to dissolve the white plate into the paper background.

## Front-end layout
- **Masthead** — edition strap top-left (no frame), centered globe + wordmark, one-line italic tagline below.
- **Live ticker** — TheSportsDB scores with placeholder fallback.
- **Breaking strip** — always-global front-page (10 headlines).
- **Top leaderboard ad** 728×90 (Google Ads placeholder).
- **Featured 2-up** — 2 large image cards from global front page. Hidden when a specific sport is active.
- **Sports Reel** — horizontal scrolling pill chips for All + 26 sports. Each chip has a chevron that toggles a dropdown of variants. Click chip → sport page. Click variant → sport page with variant chip + keyword filter.
- **GTWS panel** — renders only when Trail is active. 2026 calendar (10 races scraped from goldentrailseries.com) + 3 athletes + YouTube live CTA + inline rectangle ad.
- **Main news section** — heading "Top Sports News around the World" (or "{Sport} News around the World" on sport pages). 3 distinct columns separated by vertical dividers, each with its own kicker header (Headlines / More from the wire / Also worth a read). Pure headlines, no inline thumbnails. 300×250 medium-rectangle ads after group 1 and 3 in each column.
- **Bottom billboard ad** 970×250 (Microsoft Advertising placeholder).
- **AdPartner view** — toggled from footer. Hero "Become an AdPartner.", 3 pillar cards, contact `WSD·AdPartner@worldsportdaily.com`.

## Sports catalog (26 sports + All)
With backend mapping & dropdown variants:
- **Dedicated RSS feeds**: All, Soccer, Basketball, American Football, Running, Trail, Motor Sports, Esports.
- **Keyword-filtered (BBC Sport/Guardian general feeds)**: Cricket, Hockey, Tennis, Volleyball, Table Tennis, Baseball, Rugby, Golf, Badminton, Boxing, Swimming, Cycling, Wrestling, MMA, Handball, Gymnastics, Skiing/Snowboarding, Surfing, Martial Arts.
- Each sport has 4–8 variants (e.g., Cricket → Test, ODI, T20, The Hundred, Women's, Beach Cricket).

## Ad slot system (`<AdSlot size= network= />`)
- IAB sizes: leaderboard 728×90, rectangle 300×250, halfpage 300×600, billboard 970×250.
- Placeholders today — drop in real Google AdSense / Microsoft Audience Ads tags when account IDs are available.

## What's implemented (current)
- Full RSS ingestion + scheduler + keyword search.
- Liberty-Daily 3-column dense headline layout with column dividers and unique kickers.
- 26-sport reel with chevron-dropdown variants + per-sport pages with variant keyword filter.
- GTWS POC on Trail tab.
- AdPartner view with email CTA.
- Custom logo lockup + favicon + page title.
- Tests: 22/22 backend pytest pass, frontend Playwright 100%, zero console errors.

## Backlog
- **P1**: Dedicated RSS feeds for keyword-only sports (Cricket → CricInfo/Cricbuzz, Tennis → ATP/WTA, Golf → PGA Tour, Cycling → CyclingNews, Swimming → SwimSwam, etc.) — replaces keyword filter with proper category once a feed exists.
- **P1**: AI re-classifier (Emergent Claude Haiku) to clean Niche tab + generate "Why it matters" blurbs.
- **P1**: Real Google AdSense + Microsoft Audience Ads integration (publisher IDs + script tags).
- **P1**: Backend `/api/featured-events` so GTWS panel + future event POCs are data-driven.
- **P2**: Backend GTWS weekly scraper (cron).
- **P2**: AdPartner real signup form (publication name, RSS URL, contact email → store in MongoDB).
- **P2**: Search bar, infinite scroll, per-source logo chips, visitor-level click dedupe.
- **P2**: FastAPI on_event → lifespan migration.
- **P2**: Split App.js (~490 lines) into `/components/{SportsReel,NewsColumn,AdSlot,GTWSPanel,AdPartnerView}.jsx`.
- **P3**: V2 PaaS dashboards — programmatic event submission, tiered access (Basic / Premium / Elite).
- **P3**: "Sponsored by" chip on Featured 2-up for AdPartner premium placement.

## Next tasks
- Awaiting user direction. Likely candidates: real ad tags wired in, dedicated cricket/tennis/golf feeds, AdPartner signup form.
