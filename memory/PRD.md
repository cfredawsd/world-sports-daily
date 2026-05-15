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
- **Live ticker** — visible only on home/All. Hidden on sport sub-pages.
- **"Top Sports News from around the Globe"** section — visible only on home/All. Title pinned top-left, 3 distinct columns separated by vertical dividers with kicker headers ("The Front Page" / "What's Buzzing" / "Beyond the Big Five"). Pure headlines, no thumbnails. Sourced from the global front-page (unaffected by tab selection).
- **Top leaderboard ad** 728×90 (Google Ads placeholder) — visible only on home/All.
- **Sports NAV tabs** — horizontal scrolling tab bar (NOT pill chips). Underline-style: active tab shows a signal-red 3px bottom border. Each tab has a chevron that toggles a variant dropdown. Click tab → sport page. Click variant → sport page with variant chip + keyword filter combined with the sport's category.
- **GTWS panel** — renders only when Trail is active. 2026 calendar + 3 athletes + YouTube live CTA + inline rectangle ad.
- **Main news section** — heading "Top Sports News around the World" on home or "{Sport} News around the World" on sport pages. 3 distinct columns with vertical dividers + kicker headers (Headlines / More from the wire / Also worth a read). Pure headlines, 300×250 ads after group 1 and 3 in each column.
- **Bottom billboard ad** 970×250 (Microsoft Advertising placeholder).
- **AdPartner view** — toggled from footer.

## Page behavior
- **Home (All sport)**: Masthead → Ticker → Top Globe section → Leaderboard ad → Sports NAV → Main stream → Billboard → Footer.
- **Sport sub-page (anything other than All)**: Masthead → Sports NAV → (GTWS panel if Trail) → Main stream → Billboard → Footer. Ticker, Top Globe section, and Leaderboard ad are removed; NAV + stream float up to fill the space.

## Sports catalog (26 sports + All)
With backend mapping & dropdown variants:
- **Dedicated RSS feeds**: All, Soccer, Basketball, American Football, Running, Trail, Motor Sports, Esports.
- **Keyword-filtered (BBC Sport/Guardian general feeds)**: Cricket, Hockey, Tennis, Volleyball, Table Tennis, Baseball, Rugby, Golf, Badminton, Boxing, Swimming, Cycling, Wrestling, MMA, Handball, Gymnastics, Skiing/Snowboarding, Surfing, Martial Arts.
- Each sport has 4–8 variants (e.g., Cricket → Test, ODI, T20, The Hundred, Women's, Beach Cricket).

## Ad slot system (`<AdSlot size= network= />`)
- IAB sizes: leaderboard 728×90, rectangle 300×250, halfpage 300×600, billboard 970×250.
- Placeholders today — drop in real Google AdSense / Microsoft Audience Ads tags when account IDs are available.

## What's implemented (current)
- Full RSS ingestion + scheduler + keyword search + click tracking.
- Liberty-Daily 3-column dense headline layout with column dividers and unique kickers.
- Lead-story thumbnails per column / group for visual rhythm without losing the headline-dense aesthetic.
- 26-sport reel (tab-style underline) with chevron-dropdown variants + per-sport pages with variant keyword filter.
- Top Globe section + ticker + leaderboard ad shown only on home; auto-hidden on sport sub-pages.
- GTWS POC on Trail tab.
- **AdPartner real signup form** (`POST /api/adpartner/apply` → MongoDB `adpartner_applications`). Required fields validated client + server; consent gate links to Privacy & Terms.
- **Privacy Policy** view — explicit on what we collect (anonymous click hashes + AdPartner applications + server logs) and what we don't (no accounts, no article-body rehosting, no cross-publisher tracking). GDPR/CCPA aware.
- **Terms of Service** view — codifies the model: menu not kitchen, never reproduce article bodies, never reframe, never strip ads, never rewrite headlines, honour robots.txt + 48h takedown.
- Footer links: Privacy · Terms · AdPartners.
- Custom logo lockup + favicon + page title.
- Tests: 29/29 backend pytest, frontend Playwright 100%, zero console errors.

## Backlog (V1-launch ordered)
**Must-have before pressing DEPLOY**
- **P0**: Cookie/consent banner (GDPR + CCPA) — gates third-party ad cookies in regulated jurisdictions.
- **P0**: SEO basics — per-page `<meta description>`, OG tags, `sitemap.xml`, `robots.txt`.
- **P0**: AdPartner inbox / lightweight admin view — read applications without going into Mongo directly. Could be a simple `/api/adpartner/applications` behind a basic-auth key.
- **P1**: AI re-classifier (Emergent Claude Haiku) — clean Niche tab + optional "Why it matters" snippets.
- **P1**: Dedicated RSS feeds for the top keyword-only sports (Cricket → CricInfo/Cricbuzz, Tennis → ATP/WTA, Golf → PGA Tour).
- **P1**: Search bar (single input → `/api/news?q=`).

**Ready-to-wire when ad accounts are live**
- **P1**: Google AdSense publisher script + ad unit IDs into `<AdSlot>`.
- **P1**: Microsoft Audience Ads — same drop-in.

**High-leverage post-launch**
- **P2**: "Trending in [Sport]" mini-strip (3 most-clicked in 24h).
- **P2**: "Sponsored by [AdPartner]" chip under sport titles.
- **P2**: `/api/featured-events` so GTWS panel is data-driven; UTMB / IronMan / Tour de France plug in without code changes.
- **P2**: GTWS weekly scraper (cron) — keep calendar current.
- **P2**: Per-source publisher logo chips on stories.
- **P2**: Infinite scroll + visitor click dedupe.
- **P2**: Split App.js (~830 lines now) into `/components/*.jsx` before it crosses 1000.

**V2 — after first ad revenue / partnerships**
- **P3**: AdPartner programmatic promotion engine (slotting rules + dashboard + analytics).
- **P3**: Event-driven PaaS (pre/during/post-event flows, exclusive content, tiered access).
- **P3**: Stripe billing for AdPartners.

## Next tasks
- Awaiting user direction. Most likely: cookie banner + SEO basics + admin inbox to round out the pre-DEPLOY checklist; OR start applying for AdSense and adding dedicated feeds for Cricket/Tennis/Golf.
