# World Sports Daily — PRD (living doc, last updated by E1 before user's GitHub setup)

## Status snapshot
The MVP is functionally complete and tested. User is about to:
1. Set up GitHub and push the codebase as their backup.
2. Print the current UI and think through final V1 changes (will return with a marked-up screenshot).
3. Specifically mentioned the **top banner area feels "a bit naked"** — they want to enrich it. (See "Pending design feedback" below.)

## Original problem
User provided an HTML wireframe titled "World Sports Daily — The Front Page of Global Sports" and asked how to turn it into a dynamic site.

## Business / strategy context (from user's draft business plan, October 2025)
- **Model**: DoorDash-style "menu curator." WSD displays only title + image + link sourced from publisher RSS feeds. **Clicks ALWAYS open the publisher's page in a new tab, full publication, as published** — never reframed, rewritten, paywall-bypassed, or rehosted.
- **V1 acquisition**: programmatic partnerships + RSS feeds. Vendor-agnostic.
- **Three value-prop pillars for publishers / AdPartners**:
  1. Ad revenue stays with them — we don't strip it.
  2. Programmatic promotion of beats/articles by sport, region, event, or keyword.
  3. V2 PaaS partnership vehicle for niche sports (event-driven).
- **V2 vision**: Event-driven PaaS. Reference case = Golden Trail World Series (GTWS). Pre-event banners, during-event live YouTube embeds, post-event analytics, exclusive podcasts + athlete content. Tiered access (Basic / Premium / Elite).
- **Visual reference**: TheLibertyDaily.com — three dense columns of pure headlines, breaking strip + 2-up featured + inline ad slots.
- **Brand voice**: simplicity, quantity, fast, editorial — newspaper aesthetic.
- **Legal**: never host article bodies; respect robots.txt; prefer RSS/API over scraping; 48h takedown promise.

## User personas
- Casual fan (skims global headlines in seconds → clicks through to publisher).
- Multi-sport enthusiast (jumps NFL → NBA → soccer → trail → F1 → esports).
- (V2) Niche-sport organisers + sponsors (GTWS, Salomon, IronMan, UTMB).

## Tech stack
- Frontend: React 19 (CRA + Craco), custom CSS (paper/ink editorial palette, Bebas Neue + Newsreader + DM Mono).
- Backend: FastAPI + Motor + APScheduler + feedparser + httpx.
- DB: MongoDB.
- Hosting: Emergent preview now; user has GoDaddy domain `worldsportsdaily.com` planned for production via Emergent Deploy + custom-domain link.

## Architecture
- 20+ RSS sources mapped to 8 backend categories: football, basketball, soccer, running, trail, motorsports, esports, niche.
- APScheduler refreshes feeds every 20 min + manual `POST /api/news/refresh`.
- Collections: `articles` (upserted by SHA-1 of URL), `clicks` (24h rolling), `adpartner_applications`.
- Endpoints:
  - `GET /api/news?category=&q=&limit=` — `q` regex-escaped, case-insensitive substring on headline; `limit` clamped to 200.
  - `GET /api/news/most-visited`
  - `POST /api/news/click`
  - `POST /api/news/refresh`
  - `GET /api/categories`
  - `GET /api/scores/live` — TheSportsDB with placeholder fallback when no live matches.
  - `POST /api/adpartner/apply` — accepts AdPartner application form, stores in MongoDB.

## Brand assets (`/app/frontend/public/assets/`)
- `wsd-logo.png` — original cropped logo (date strip removed).
- `wsd-globe.png` — globe only (top half of original logo).
- `wsd-wordmark.png` — "World Sports Daily" wordmark (bottom half).
- All rendered with `mix-blend-mode: multiply` so the white plate dissolves into the paper background.
- Favicon + browser title configured.

## Visual system
- Palette: paper `#f4efe6`, ink `#0b0b0c`, signal red `#ff3024`, lane yellow `#ffd23b`.
- Fonts: Bebas Neue (display), Newsreader (serif body), DM Mono (meta/tags).
- Aesthetic: editorial newspaper / scoreboard hybrid. Tab-style navigation (no pill chips). 3-column dense headline grids with vertical dividers throughout.

## Current home page layout (top to bottom)
1. **Masthead** — edition strap top-left (no frame), centered globe + wordmark, italic one-line tagline below.
2. **Live ticker** — TheSportsDB scores looping marquee.
3. **BriefStrip** — 3-column text-only headline strip (12 stories, ~4 per column, some with signal-red emphasis). Pure text, no headers, no images. Added per user request as the "small 3-column section between ticker and Top Globe."
4. **"Top Sports News from around the Globe"** — 3 distinct columns with kicker headers ("The Front Page" / "What's Buzzing" / "Beyond the Big Five"). Lead story in each column has a 4:3 thumbnail. Title pinned top-left.
5. **728×90 Google Ads leaderboard** placeholder.
6. **Sports NAV tabs** — horizontal scrolling tab bar (underline-style, signal-red active state). 26 sports + All. Each tab has a chevron that toggles a variant dropdown.
7. **SportTeasers** — 3-column section below the NAV, ~9 sports previewed (3 per column) with sport name → sport page + 2 sample headline links. Auto-hidden on sport sub-pages.
8. **GTWS panel** — renders only when Trail is active. 2026 race calendar (10 races scraped from goldentrailseries.com) + 3 athletes-to-watch + YouTube CTA + inline rectangle ad.
9. **"Top Sports News around the World" main stream** — 3 distinct columns with kicker headers ("Headlines" / "More from the wire" / "Also worth a read"). Lead story of each 5-story group has a thumbnail. 300×250 ads after groups 1 and 3.
10. **970×250 Microsoft Advertising billboard** placeholder.
11. **Footer** — "© World Sports Daily — We surface and lift publisher headlines…" + Privacy / Terms / AdPartners links + "Become an AdPartner" + "Pull latest" buttons.

## Sport sub-page behavior
When user clicks any sport in NAV, the ticker + BriefStrip + Top Globe section + leaderboard ad are **hidden** so the NAV and main 3-column stream float up to fill the space. GTWS panel shows only when Trail is active. Featured 2-up (deprecated, no longer rendered) is also hidden.

## Sports catalog (All + 26 sports)
With backend category mapping + variant dropdowns:
- **Dedicated RSS feeds**: All, Soccer, Basketball, American Football, Running, Trail, Motor Sports, Esports.
- **Keyword-filtered (BBC Sport / Guardian general feeds)**: Cricket, Hockey, Tennis, Volleyball, Table Tennis, Baseball, Rugby, Golf, Badminton, Boxing, Swimming, Cycling, Wrestling, MMA, Handball, Gymnastics, Skiing/Snowboarding, Surfing, Martial Arts.
- Each sport has 4–8 variants (e.g., Cricket → Test, ODI, T20, The Hundred, Women's, Beach Cricket).
- When both `cat` and a `variant` are set, both filters apply (no leaking across sports).

## Ad slot system (`<AdSlot size= network= />`)
- IAB sizes: leaderboard 728×90, rectangle 300×250, halfpage 300×600, billboard 970×250.
- Placeholders today — drop-in for Google AdSense / Microsoft Audience Ads when accounts are live.

## AdPartner application
- **Form** (replaced earlier email-only CTA) — fields: publication, contact name, email, role, website, RSS URL, sports-covered chips (any of 26), partnership-interest dropdown, message, consent checkbox.
- Consent gate links inline to Privacy + Terms views.
- POSTs to `POST /api/adpartner/apply` → MongoDB.
- Submission confirmation state.
- Email regex permissive but rejects obviously-bad addresses.

## Privacy Policy + Terms of Service
- Privacy: explicit on what we collect (anonymous 24h click hashes + AdPartner applications + standard server logs). No accounts, no cross-publisher tracking, no article-body rehosting. GDPR + CCPA aware.
- Terms: codifies the menu/kitchen positioning — never reproduce article bodies, never reframe, never strip ads, never rewrite headlines, honour robots.txt, 48h takedown promise.
- Both reachable from footer + inline from the AdPartner consent checkbox.

## Tests
- Backend: 29/29 pytest cases pass (covers RSS ingest, /api/news with category/q/limit, click tracking, most-visited, refresh, scores fallback, adpartner valid/invalid/missing-field paths).
- Frontend: Playwright e2e 100% across home, sport sub-pages, NAV tabs, variant dropdowns, BriefStrip, TopGlobeSection, SportTeasers, GTWS panel, AdPartner form, Privacy view, Terms view.
- Zero unexpected console errors. Test-seeded `TEST_*` docs in `adpartner_applications` cleaned up.

## Pending design feedback (from user, awaiting next session)
- **Top banner area feels "a bit naked"** — user will return with a marked-up screenshot showing exactly what to add/change. Hold off on touching it until then.
- User is printing the current UI to think through V1 changes.

## Recommendations + V1 launch to-do list (ordered, pruned of dead/redundant items)

### 🚀 Must-have before pressing DEPLOY
- **P0**: Cookie / consent banner (GDPR + CCPA) — gates third-party ad cookies. Required before AdSense.
- **P0**: SEO basics — per-page `<meta description>`, OG tags, `sitemap.xml`, `robots.txt`.
- **P0**: Lightweight admin view (key-protected) to read AdPartner applications without going into MongoDB directly.
- **P0**: Address the "top banner area is naked" feedback (await user screenshot).
- **P1**: AI re-classifier using Emergent LLM Claude Haiku — re-tag headlines from catch-all feeds + optional "Why it matters" snippets.
- **P1**: Dedicated RSS feeds for the top 3 keyword-only sports (Cricket → CricInfo, Tennis → ATP/WTA, Golf → PGA).
- **P1**: Search bar (single input → `/api/news?q=`).

### 💰 Ready-to-wire when ad accounts are live
- **P1**: Google AdSense publisher script + ad unit IDs into `<AdSlot>`. (User to apply soon — AdSense review takes 1–4 weeks.)
- **P1**: Microsoft Audience Ads — same drop-in pattern.

### ✨ High-leverage post-launch
- **P2**: "Trending in [Sport]" mini-strip — 3 most-clicked headlines in 24h. Doubles as premium AdPartner inventory.
- **P2**: "Sponsored by [AdPartner]" chip under sport titles.
- **P2**: `/api/featured-events` — moves GTWS panel from hardcoded to data-driven; lets UTMB / IronMan / Tour de France plug in.
- **P2**: GTWS weekly scraper (cron) so the calendar stays current.
- **P2**: Per-source publisher logo chips on stories.
- **P2**: Infinite scroll + visitor-level click dedupe.
- **P2**: Split App.js (~900 lines now) into `/components/*.jsx` before it crosses 1200.
- **P2**: "Try my feed" button on AdPartner form — validates RSS URL inline.

### 🔮 V2 — after first ad revenue / partnerships
- **P3**: AdPartner programmatic promotion engine (slotting rules + dashboard + analytics).
- **P3**: Event-driven PaaS (pre/during/post-event flows, exclusive content, tiered access).
- **P3**: Stripe billing for AdPartners.

## Deployment & domain plan (from user dialogue)
- **GitHub**: user is setting up now as the off-platform backup.
- **Deploy**: Emergent's managed hosting — 50 credits/month per deployed app, auto SSL, rollback included.
- **Custom domain**: GoDaddy domain (`worldsportsdaily.com`) to be linked via Emergent's "Link domain" → Entri DNS flow. Users hit `https://www.worldsportsdaily.com`; the `.emergent.app` URL stays as invisible fallback.
- **Email**: `WSD.AdPartner@worldsportdaily.com` placeholder used throughout site copy — user to set up real mailbox before launch.
- **Code portability**: Code is fully portable via GitHub. WSD can later move to Vercel (frontend) + Render (backend) + MongoDB Atlas if desired, but staying on Emergent is the recommended launch path.

## Working agreement with user (important for future sessions)
- **Be additive, not destructive.** When asked to add a section, ADD it — don't restructure surrounding components.
- Confirm scope before any change that touches multiple existing components.
- Don't run testing agent for purely visual tweaks — only after meaningful logic changes.
- The user values: simplicity, the editorial aesthetic, respect for publishers' IP, keeping the file structure clean.

## Next session restart guide
1. Check this PRD first to absorb context.
2. User will likely arrive with a printed/marked-up screenshot showing top-banner-area adds. Wait for it before touching that area.
3. After that, natural next P0 items in order: cookie banner → SEO basics → admin inbox → AI re-classifier → dedicated feeds → search bar.
4. Keep commits to GitHub small and labelled (one feature per push).
5. Don't deploy until P0s are done — saves the 50-credit/month meter from starting prematurely.
