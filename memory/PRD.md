# World Sports Daily — PRD (living doc, last updated by E1 before user's GitHub setup)

## Status snapshot
The MVP is functionally complete and tested. User is about to set up GitHub and push the codebase as their backup.

**Just completed (May 15 morning)**: Massive content-source expansion from 20 → 69 RSS sources, backend categories expanded from 8 → 24, and frontend SPORTS catalog updated so each sport now has its own dedicated `cat` (most no longer rely on keyword fallback). 944 articles ingested across 21 of 24 categories on first refresh. Added per-feed 10s timeout so unreachable feeds (e.g. nba.com timed out) don't hang the whole ingest. Added fallback hero images for every new category.

**Empty categories awaiting better feeds (V1 backlog)**: `tabletennis`, `badminton`, `surfing` — the official sport-federation sites either don't expose RSS or block our request. These sport pages still render with an "empty state" message so users know we cover them.

**Pending design feedback (next session)**: User said the **top banner area feels "a bit naked"** — they will return with a marked-up screenshot showing exactly what to add. Hold off on the masthead/banner area until that arrives.

## Recent dialogue confirmed (process learnings)
- Confirmed to user that nothing is lost between sessions — all code lives in `/app/`, all decisions live in this PRD. The headlines visually change every 20 min because RSS feeds refresh; the layout never changes.
- User locking in now to do GitHub setup. After that, every code state will also live in their GitHub repo as off-platform insurance.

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
- **69 RSS sources** mapped to **24 backend categories**: football, basketball, soccer, running, trail, motorsports, esports, tennis, volleyball, tabletennis, rugby, golf, badminton, boxing, swimming, cycling, wrestling, mma, handball, gymnastics, skiing, surfing, martial, niche.
- APScheduler refreshes feeds every 20 min + manual `POST /api/news/refresh`.
- **Per-feed 10s timeout** (added in this session) prevents unreachable feeds from blocking the batch.
- Collections: `articles` (upserted by SHA-1 of URL), `clicks` (24h rolling), `adpartner_applications`.
- Endpoints:
  - `GET /api/news?category=&q=&limit=` — `q` regex-escaped, case-insensitive substring on headline; `limit` clamped to 200.
  - `GET /api/news/most-visited`
  - `POST /api/news/click`
  - `POST /api/news/refresh`
  - `GET /api/categories`
  - `GET /api/scores/live` — TheSportsDB with placeholder fallback when no live matches.
  - `POST /api/adpartner/apply` — accepts AdPartner application form, stores in MongoDB.

## Content source list (first ingest)
Working sources by category (from user's "initial v1 content sources" doc, May 15):
- **Football (American)**: ESPN NFL, CBS NFL, Yahoo NFL, Bleacher Report NFL, NFL.com (atom)
- **Basketball**: ESPN NBA, CBS NBA, Yahoo NBA, NBA.com (timed out — kept in list), Bleacher Report NBA
- **Soccer**: BBC Football, Guardian Football, ESPN Soccer, Sky Sports Football
- **Tennis**: Tennis.com, ESPN Tennis, BBC Tennis ← BBC is the working source
- **Volleyball**: FIVB, Volleyball World, Volleyball Magazine ← Volleyball Magazine working
- **Table Tennis**: Table Tennis Daily, ITTF ← both return 0 (no working feed yet)
- **Rugby**: RugbyPass, BBC Rugby Union, Guardian Rugby
- **Golf**: Golf Digest, BBC Golf, Guardian Golf, PGA Tour ← BBC + Guardian working
- **American Football** (extra): Bleacher Report, NFL.com atom
- **Badminton**: BWF ← returns 0 (no working feed yet)
- **Boxing**: Boxing Scene, The Ring Magazine, BBC Boxing
- **Running**: Runner's World, Let's Run, World Athletics
- **Trail/Ultra**: iRunFar, Trail Running Mag
- **Swimming**: SwimSwam, Swimming World
- **Cycling**: Cyclingnews, Velo (Outside), Pro Cycling UK
- **Motorsports**: Autosport, ESPN F1, Motorsport.com, BBC F1
- **Wrestling**: Wrestling Inc
- **MMA**: MMA Fighting, Sherdog, BBC MMA
- **Esports**: Dot Esports, ESPN Esports, HLTV, Liquipedia News
- **Handball**: IHF, Eurohandball
- **Gymnastics**: USA Gymnastics, BBC Gymnastics
- **Skiing/Snowboarding**: FIS Ski, Snowboarder, Ski Racing, Unofficial Networks
- **Surfing**: World Surf League, Surfline ← both return 0 (no working feed yet)
- **Martial Arts**: World Taekwondo, IJF Judo, BJJ Heroes
- **Drone Racing (Esports tag)**: MultiGP, Drone Racing League
- **Xbox Esports (Esports tag)**: Halo Waypoint
- **Niche catch-all**: BBC Sport (Other), Guardian Sport

## Article counts after first ingest (May 15)
football 182 · basketball 101 · soccer 101 · esports 74 · motorsports 64 · niche 60 · mma 39 · skiing 30 · cycling 30 · golf 29 · rugby 28 · trail 26 · running 22 · swimming 20 · wrestling 16 · gymnastics 15 · tennis 14 · boxing 13 · volleyball 10 · martial 10 · handball 10 · tabletennis 0 · badminton 0 · surfing 0 → **944 total**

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
- **Dedicated RSS feeds (most sports now)**: All, Soccer, Basketball, American Football, Running, Trail, Motor Sports, Esports, Tennis, Volleyball, Rugby, Golf, Boxing, Swimming, Cycling, Wrestling, MMA, Handball, Gymnastics, Skiing/Snowboarding, Martial Arts.
- **Still keyword-filtered (no dedicated feed yet)**: Cricket, Hockey, Table Tennis, Baseball, Badminton, Surfing.
- **Empty (in NAV but 0 articles, awaiting better source)**: Table Tennis, Badminton, Surfing.
- Each sport has 4–9 variants (e.g., Cricket → Test, ODI, T20, The Hundred, Women's, Beach Cricket; Esports now includes Drone Racing + Halo / Xbox).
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

### 🚀 Just completed (Iter 7 — May 16, content density push)
- **Diagnosed the "no content" issue**: Most of the official-league RSS URLs the Excel sheet listed are DEAD (NBA, NFL, NHL, MLB, Premier League, LaLiga, MLS, ITTF, BWF, PGA Tour all return 0 entries — they don't actually publish RSS at those paths anymore).
- **Universal fix — Google News RSS layer**: Added 35 Google News topic-search feeds (one per sport + sub-topic like NBA, Premier League, IPL, Champions League, WNBA, PWHL, World Marathon Majors, …). Each returns ~100 fresh headlines from real publishers worldwide. Total feeds 84 → 129.
- **Async fetch rewrite**: `_fetch_feed` now uses `httpx.AsyncClient` (with browser UA + Accept headers) to download the feed bytes, then hands the bytes to `feedparser.parse` in a thread. Eliminates the thread-pool starvation that was killing Google News on the previous run.
- **Publisher attribution preserved**: For Google News items, `entry.source.title` is read out so the displayed source is the actual publisher (Mashable, NYT, BBC, Reuters, …), not "Google News · NFL". The trailing " - Publisher" that Google News appends to titles is also stripped. This is critical for the DoorDash-menu business model.
- **Content surge**: 944 → **2,451 articles** (+159%). Every previously-empty category (table tennis, badminton, surfing) now has 25 headlines. Hockey 46 → 128. Cricket 30 → 107. Marathons new at 82. AI reclassifier re-tagged 30 niche headlines.
- **New `marathon` category + Marathons panel**: 26 sports → 27. Dedicated tab with 32-race 2026 calendar (8 World Marathon Majors + 24 international) — Tokyo, Boston, London, Berlin, Chicago, NYC + Sydney, Cape Town, Valencia, Paris, Rome, Hamburg, Rotterdam, Shanghai, Seoul, Osaka, Rio, LA, Toronto, Lisbon, Mumbai, Madrid, Stockholm, Vienna, Dublin, Beijing, Honolulu, Santiago, Singapore, Copenhagen, Addis Ababa. Each row links to the race's own page.

### ✅ Previously completed (Iter 6 — May 15 evening session)
- Cookie / Consent Banner, SEO basics (robots, sitemap, OG, JSON-LD), Search bar, AI Headline Re-classifier (Claude Haiku via Emergent LLM key).

### 🚀 Remaining V1 launch to-do
- **P0**: Lightweight admin view (key-protected) to read AdPartner applications without going into MongoDB directly.
- **P0**: Address the "top banner area is naked" feedback (await user screenshot).
- **P1**: Find working feeds for the 3 empty categories: **Table Tennis, Badminton, Surfing**.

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
