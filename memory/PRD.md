# World Sports Daily — PRD (living doc)

_Last updated: Iter 9, June 12 2026 — Editorial Staff Command Center + Master Source Dashboard live._

## Status snapshot
WSD now has its first editor-facing back-office. A single shared editor account (`EditorWSDAllaccess`) signs in via the footer "Editorial Staff" link, lands on a Command Center hub with 6 module cards, and can open a fully-functional Master Source Dashboard that CRUDs the 129 RSS feeds previously hardcoded in `server.py`. The hardcoded list is now seeded into MongoDB on first boot (`db.feed_sources`); `refresh_all_feeds()` reads from the DB on every cycle. The 5 sister modules (Articles Inbox, Templates Library, Pages Manager, Featured Events, AdPartner Inbox) are scaffolded as "next session" cards.

**Last few iterations**:
- **Iter 9 (Jun 12)**: Editorial Staff auth + Command Center shell + Master Source Dashboard v1 (full CRUD, toggle, test, Google News query builder helper, live preview). RSS_SOURCES migrated from code to `db.feed_sources`. JWT-based session token in sessionStorage. Brute-force lockout (5 fails → 15 min). Footer link "Editorial Staff". Newspaper convention adopted globally.
- **Iter 8 (May 25 evening)**: User-uploaded `WSD_logo_banner_v2.png` banner replaces the old globe+wordmark lockup. Edition line top-left, Search bar top-right, both aligned to masthead ends. Dark-blue accents throughout. Page background switched from cream tan to almost-white blue. Double-line dark-blue rule under masthead.
- **Iter 8 (May 16)**: Featured Events `/api/featured-events` data-driven panels + "Trending in [Sport]" 24h click rail. GTWS dead code pruned.
- **Iter 7 (May 16)**: Google News fallback layer + async httpx fetch — 944 → 2,451 articles. Marathons category with 32-race 2026 calendar.
- **Iter 6 (May 15 evening)**: Cookie/Consent Banner, SEO basics, Search bar, AI Headline Re-classifier (Claude Haiku via Emergent LLM key).

**Pending design feedback (still open)**: User said the **top banner area feels "a bit naked"** — they will return with a marked-up screenshot showing what to add. Hold off on touching the masthead until that arrives.

**Empty categories status**: ✅ RESOLVED in Iter 7. Table Tennis / Badminton / Surfing now have 25 headlines each via Google News fallback feeds with real publisher attribution.

## Recent dialogue confirmed (process learnings)
- Confirmed to user that nothing is lost between sessions — all code lives in `/app/`, all decisions live in this PRD. The headlines visually change every 12h because RSS feeds refresh; the layout never changes.
- User connected GitHub and confirmed the "Save to GitHub" one-click incremental push workflow works for them. Vercel/Netlify auto-rebuild from those pushes.
- User confirmed PRD.md is the right home for backlog/ideas/todos. When the file crosses 700 lines we'll split into PRD.md + CHANGELOG.md + ROADMAP.md.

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

### 🚀 Just completed (Iter 8 — May 16, P1 batch)
- **`/api/featured-events`** — data-driven panels replace the hardcoded GTWS block. New collection `featured_events` (auto-seeded at startup, idempotent). 4 events ship by default:
  - GTWS 2026 (trail, partner-highlighted with yellow accent strip)
  - UTMB World Series 2026 (trail)
  - IRONMAN World Championship 2026 (running)
  - Tour de France 2026 (cycling)
  Each has pretitle, title, sub, CTA, calendar (N races with date/name/country/tier/url), athletes (name/country/note), is_partner flag, ordering. Frontend `<FeaturedEventsPanel />` reads the API on every sport switch and renders the matching event(s) for the active tab. Add a new league/event without code: just `db.featured_events.insert_one({...})`. New endpoint `POST /api/featured-events/seed` for fresh DB resets.
- **"Trending in [Sport]" strip** — top-3 most-clicked headlines (24h) for the current sport, rendered as 3 numbered cards with hover lift, signal-red rank, source + click count. Falls back to most-recent in category when click history is empty so the rail never blanks. Hidden on the home (All) tab and while searching. Endpoint `GET /api/news/most-visited?category=X&limit=3`.
- **AI re-classifier** continues to enrich niche articles with "Why it matters" blurbs (now visible in the Trending strip context too).

### ✅ Previously completed
- Iter 7 (May 16, content density): Google News fallback layer + async httpx fetch — 944 → 2,451 articles. New `marathon` category with 32-race 2026 World Marathon Majors calendar. Publisher attribution preserved (entry.source.title surfacing).
- Iter 6 (May 15 evening): Cookie/Consent Banner, SEO basics (robots.txt, sitemap.xml, OG tags, JSON-LD), Search bar, AI Headline Re-classifier (Claude Haiku via Emergent LLM key).

### 🚀 Remaining V1 launch to-do
- **P0**: Lightweight admin view (key-protected) to read AdPartner applications without going into MongoDB directly.
- **P0**: Address the "top banner area is naked" feedback (await user screenshot).
- **P1**: Find working feeds for the 3 empty categories: **Table Tennis, Badminton, Surfing** (now backed by Google News — done in Iter 7).

### 💰 Ready-to-wire when ad accounts are live
- **P1**: Google AdSense publisher script + ad unit IDs into `<AdSlot>`. (User to apply soon — AdSense review takes 1–4 weeks.)
- **P1**: Microsoft Audience Ads — same drop-in pattern.

### ✨ High-leverage post-launch
- **P2**: "Sponsored by [AdPartner]" chip under sport titles.
- **P2**: GTWS weekly scraper (cron) so the calendar stays current automatically.
- **P2**: Per-source publisher logo chips on stories.
- **P2**: Infinite scroll + visitor-level click dedupe.
- **P2**: Split App.js (~1.2k lines now) into `/components/*.jsx`.
- **P2**: "Try my feed" button on AdPartner form — validates RSS URL inline.
- **P2**: Admin UI for `/api/featured-events` — add/edit panels without DB access.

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
1. Read this PRD first to absorb context — Iter 8 snapshot at the top is the most recent state.
2. User may arrive with a marked-up screenshot showing top-banner-area adds. **Wait for it before touching that area.**
3. Suggested next P0 items in priority order:
   a. Build `/admin` view (key-protected) for AdPartner applications inbox + (bonus) Featured Events CRUD form.
   b. Apply user's masthead changes once screenshot lands.
   c. Apply for Google AdSense + Microsoft Audience Ads.
4. Don't deploy until P0s are done — saves the 50-credit/month meter from starting prematurely.
5. Keep commits to GitHub small and labelled (one feature per "Save to GitHub" click is ideal).
