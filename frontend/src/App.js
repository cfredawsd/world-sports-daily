import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "@/App.css";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

/* Sports catalog — backend `cat` is one of our 8 ingested categories;
   `q` is a keyword filter applied when the category doesn't have a dedicated
   feed yet (BBC Sport / Guardian general feeds carry the headlines). */
const SPORTS = [
  { id: "all", label: "All", cat: null, q: null, variants: [] },
  { id: "soccer", label: "Soccer", cat: "soccer", q: null,
    variants: ["Outdoor 11-a-side", "Futsal", "Beach Soccer", "Indoor", "Women's", "Youth"] },
  { id: "cricket", label: "Cricket", cat: null, q: "cricket",
    variants: ["Test", "One Day", "T20", "The Hundred", "Women's", "Beach Cricket"] },
  { id: "basketball", label: "Basketball", cat: "basketball", q: null, newBadge: true,
    variants: ["5v5", "3x3", "Streetball", "Wheelchair", "Women's", "Youth"] },
  { id: "hockey", label: "Hockey", cat: null, q: "hockey",
    variants: ["Field Hockey", "Ice Hockey", "Roller Hockey", "Street Hockey", "Indoor"] },
  { id: "tennis", label: "Tennis", cat: null, q: "tennis",
    variants: ["Hard Court", "Clay", "Grass", "Doubles", "Wheelchair", "Paddle Tennis"] },
  { id: "volleyball", label: "Volleyball", cat: null, q: "volleyball",
    variants: ["Indoor 6v6", "Beach Volleyball", "Sitting Volleyball", "Snow Volleyball"] },
  { id: "tabletennis", label: "Table Tennis", cat: null, q: "table tennis",
    variants: ["Singles", "Doubles", "Team", "Para Table Tennis"] },
  { id: "baseball", label: "Baseball", cat: null, q: "baseball",
    variants: ["MLB-style", "Softball", "Baseball5", "Youth", "Women's"] },
  { id: "rugby", label: "Rugby", cat: null, q: "rugby",
    variants: ["Rugby Union", "Rugby League", "Rugby Sevens", "Touch Rugby", "Wheelchair"] },
  { id: "golf", label: "Golf", cat: null, q: "golf",
    variants: ["Stroke Play", "Match Play", "Scramble", "Topgolf", "Mini Golf"] },
  { id: "football", label: "American Football", cat: "football", q: null,
    variants: ["NFL", "College", "Flag Football", "Arena", "Women's"] },
  { id: "badminton", label: "Badminton", cat: null, q: "badminton",
    variants: ["Singles", "Doubles", "Mixed Doubles", "Para Badminton"] },
  { id: "boxing", label: "Boxing", cat: null, q: "boxing",
    variants: ["Professional", "Amateur", "Olympic", "Kickboxing", "Muay Thai"] },
  { id: "running", label: "Running", cat: "running", q: null,
    variants: ["Trail", "Road", "Mountain", "Track & Field", "Ultra", "Triathlon", "Cross Country", "Marathon"] },
  { id: "trail", label: "Trail", cat: "trail", q: null,
    variants: ["GTWS", "UTMB", "Ultra 50K+", "Vertical K"] },
  { id: "swimming", label: "Swimming", cat: null, q: "swim",
    variants: ["Pool", "Open Water", "Synchronized", "Diving", "Water Polo"] },
  { id: "cycling", label: "Cycling", cat: null, q: "cycling",
    variants: ["Road", "Mountain Bike", "Track", "BMX", "Cyclocross", "Gravel", "E-Bike"] },
  { id: "motorsports", label: "Motor Sports", cat: "motorsports", q: null,
    variants: ["Formula 1", "MotoGP", "NASCAR", "Rally", "IndyCar", "Drag Racing"] },
  { id: "wrestling", label: "Wrestling", cat: null, q: "wrestling",
    variants: ["Freestyle", "Greco-Roman", "Folkstyle", "Pro Wrestling", "Beach Wrestling"] },
  { id: "mma", label: "MMA", cat: null, q: "mma|ufc",
    variants: ["UFC", "ONE Championship", "Bellator", "Amateur", "Women's"] },
  { id: "esports", label: "Esports", cat: "esports", q: null,
    variants: ["League of Legends", "Valorant", "CS2", "Dota 2", "Fortnite", "PUBG", "Mobile Legends"] },
  { id: "handball", label: "Handball", cat: null, q: "handball",
    variants: ["Team Handball", "Beach Handball", "Para Handball"] },
  { id: "gymnastics", label: "Gymnastics", cat: null, q: "gymnastic",
    variants: ["Artistic", "Rhythmic", "Trampoline", "Acrobatic", "Power Tumbling"] },
  { id: "skiing", label: "Skiing / Snowboarding", cat: null, q: "ski|snowboard",
    variants: ["Alpine Skiing", "Freestyle", "Cross-Country", "Snowboarding", "Biathlon"] },
  { id: "surfing", label: "Surfing", cat: null, q: "surf",
    variants: ["Shortboard", "Longboard", "Big Wave", "Stand-Up Paddle", "Bodyboarding"] },
  { id: "martial", label: "Martial Arts", cat: null, q: "karate|judo|taekwondo|jiu.?jitsu|kung fu|aikido",
    variants: ["Karate", "Taekwondo", "Judo", "Jiu-Jitsu", "Kung Fu", "Aikido", "Kickboxing"] },
];

const GTWS_RACES = [
  { date: "Mar 08", name: "Warburton Trail Festival", country: "Australia", tier: "National" },
  { date: "Mar 22", name: "Salomon EcoTrail Paris", country: "France", tier: "National" },
  { date: "May 17", name: "Zegama – Aizkorri", country: "Spain", tier: "World Series" },
  { date: "May 24", name: "Ledro Sky Trentino", country: "Italy", tier: "World Series" },
  { date: "Jul 05", name: "Quebec Mega Trail", country: "Canada", tier: "World Series" },
  { date: "Aug 01", name: "Salomon Pitz Alpine Glacier", country: "Austria", tier: "World Series" },
  { date: "Aug 08", name: "Sierre-Zinal", country: "Switzerland", tier: "World Series" },
  { date: "Sep 20", name: "Myoko Trail", country: "Japan", tier: "World Series" },
  { date: "Sep 27", name: "Jinshanling Great Wall", country: "China", tier: "World Series" },
  { date: "Oct 24", name: "Muju Trail — Grand Finale", country: "South Korea", tier: "Finale" },
];
const GTWS_ATHLETES = [
  { name: "Elhousine Elazzaoui", country: "🇲🇦 Morocco", note: "Reigning men's series champion · four wins last season" },
  { name: "Sophia Laukli", country: "🇺🇸 USA", note: "World Cup skier turned trail dominator" },
  { name: "Kilian Jornet", country: "🇪🇸 Spain", note: "The face of mountain running — wherever he toes the line, cameras follow" },
];

const timeAgo = (iso) => {
  if (!iso) return "";
  const d = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (d < 60) return `${Math.round(d)}s ago`;
  if (d < 3600) return `${Math.round(d / 60)}m ago`;
  if (d < 86400) return `${Math.round(d / 3600)}h ago`;
  return `${Math.round(d / 86400)}d ago`;
};

/* ─── AD SLOTS ─────────────────────────────────────────────────────────── */
function AdSlot({ size = "rectangle", network = "google" }) {
  const sizes = {
    leaderboard: { w: 728, h: 90, label: "728 × 90 Leaderboard" },
    rectangle: { w: 300, h: 250, label: "300 × 250 Medium Rectangle" },
    halfpage: { w: 300, h: 600, label: "300 × 600 Half-Page" },
    billboard: { w: 970, h: 250, label: "970 × 250 Billboard" },
  };
  const s = sizes[size] || sizes.rectangle;
  const netLabel = network === "microsoft" ? "Microsoft Advertising" : "Google Ads";
  return (
    <div className={`adslot adslot-${size}`} style={{ maxWidth: s.w, aspectRatio: `${s.w} / ${s.h}` }} data-testid={`adslot-${size}`}>
      <div className="adslot-inner">
        <div className="adslot-label">Advertisement · {netLabel}</div>
        <div className="adslot-size">{s.label}</div>
      </div>
    </div>
  );
}

/* ─── DENSE HEADLINE LINK (optional small thumbnail) ───────────────────── */
function HeadlineLink({ article, emphasis, withImage, onClick }) {
  return (
    <div
      className={`h-link${emphasis ? " emphasis" : ""}${withImage ? " with-image" : ""}`}
      data-testid={`story-link-${article.id}`}
      onClick={() => onClick(article)}
    >
      {withImage && article.image && (
        <div
          className="h-thumb"
          style={{ backgroundImage: `url('${article.image}')` }}
          aria-hidden="true"
        />
      )}
      <div className="h-body">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => { e.stopPropagation(); onClick(article); }}
        >
          {article.headline}
        </a>
        <div className="h-source">
          {article.source}{article.clicks_24h > 0 && ` · ${article.clicks_24h} reads`} · {timeAgo(article.published_at)}
        </div>
      </div>
    </div>
  );
}

function NewsColumn({ articles, columnIndex, onOpen, header }) {
  const groups = [];
  for (let i = 0; i < articles.length; i += 5) groups.push(articles.slice(i, i + 5));
  return (
    <div className={`h-column h-column-${columnIndex + 1}`} data-testid={`column-${columnIndex + 1}`}>
      <div className="h-colhead">{header}</div>
      {groups.map((grp, gi) => (
        <div key={gi}>
          <div className="h-group">
            {grp.map((a, idx) => (
              <HeadlineLink
                key={a.id}
                article={a}
                emphasis={a.clicks_24h >= 3}
                /* one thumbnail per group for visual rhythm — leads the group */
                withImage={idx === 0}
                onClick={onOpen}
              />
            ))}
          </div>
          {gi === 0 && <AdSlot size="rectangle" network={columnIndex === 1 ? "microsoft" : "google"} />}
          {gi === 2 && <AdSlot size="rectangle" network="google" />}
        </div>
      ))}
    </div>
  );
}

function LiveTicker({ scores }) {
  const items = useMemo(() => (scores && scores.length ? [...scores, ...scores] : []), [scores]);
  return (
    <div className="live-ticker" data-testid="live-ticker">
      <div className="live-badge"><span className="live-dot" /><span>Live Now</span></div>
      <div className="live-viewport">
        <div className="live-track">
          {items.length === 0 ? <span>Pulling live scores…</span> : items.map((s, i) => (
            <span key={i}><span className="league">{s.league}</span>{s.home} {s.score} {s.away} • {s.status}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── TOP GLOBE SECTION — 3 distinct columns of pure headlines ─────────── */
function TopGlobeSection({ articles, onOpen }) {
  if (!articles || articles.length === 0) return null;
  // Round-robin into 3 columns; show ~5 per column for an above-the-fold preview.
  const cols = [[], [], []];
  articles.slice(0, 18).forEach((a, i) => cols[i % 3].push(a));
  const headers = ["The Front Page", "What's Buzzing", "Beyond the Big Five"];
  return (
    <section className="globe-top" data-testid="top-globe-section">
      <header className="globe-top-head">
        <h2 data-testid="top-globe-title">Top Sports News from around the Globe</h2>
        <span className="globe-top-accent">Live · refreshed every 20 min</span>
      </header>
      <div className="globe-top-grid">
        {cols.map((c, idx) => (
          <div key={idx} className="globe-col" data-testid={`globe-col-${idx + 1}`}>
            <div className="h-colhead">{headers[idx]}</div>
            {c.map((a, i) => (
              <HeadlineLink
                key={a.id}
                article={a}
                emphasis={a.clicks_24h >= 3}
                /* lead story in each column gets the image */
                withImage={i === 0}
                onClick={onOpen}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function FeaturedTwoUp({ articles, onOpen }) {
  // Removed from layout in iter 4; kept as a hook for a future "Featured 2-up" reintroduction.
  if (!articles || articles.length < 2) return null;
  return null;
}

/* ─── SPORTS REEL ──────────────────────────────────────────────────────── */
function SportsReel({ activeSport, onPickSport, onPickVariant }) {
  const [openId, setOpenId] = useState(null);
  const reelRef = useRef(null);

  const scroll = (dir) => {
    if (reelRef.current) reelRef.current.scrollBy({ left: dir * 360, behavior: "smooth" });
  };

  return (
    <div className="reel-wrap" data-testid="sports-reel">
      <button className="reel-arrow reel-left" onClick={() => scroll(-1)} aria-label="Scroll left">‹</button>
      <div className="reel" ref={reelRef}>
        {SPORTS.map((s) => {
          const isActive = activeSport === s.id;
          const isOpen = openId === s.id;
          return (
            <div key={s.id} className={`reel-item${isActive ? " active" : ""}`} data-testid={`reel-${s.id}`}>
              <button
                className="reel-btn"
                onClick={() => { onPickSport(s.id); setOpenId(null); }}
                data-testid={`reel-btn-${s.id}`}
              >
                {s.label}
                {s.newBadge && <span className="new-badge">NEW</span>}
              </button>
              {s.variants.length > 0 && (
                <button
                  className={`reel-caret${isOpen ? " open" : ""}`}
                  onClick={(e) => { e.stopPropagation(); setOpenId(isOpen ? null : s.id); }}
                  aria-label={`Show ${s.label} variants`}
                  data-testid={`reel-caret-${s.id}`}
                >▾</button>
              )}
              {isOpen && (
                <div className="reel-menu" data-testid={`reel-menu-${s.id}`}>
                  <div className="reel-menu-head">{s.label}</div>
                  {s.variants.map((v) => (
                    <button
                      key={v}
                      className="reel-menu-item"
                      onClick={() => { onPickVariant(s.id, v); setOpenId(null); }}
                      data-testid={`reel-variant-${s.id}-${v.replace(/\W+/g, "-").toLowerCase()}`}
                    >{v}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <button className="reel-arrow reel-right" onClick={() => scroll(1)} aria-label="Scroll right">›</button>
    </div>
  );
}

/* ─── GTWS POC PANEL (Trail) ───────────────────────────────────────────── */
function GTWSPanel() {
  return (
    <section className="gtws-panel" data-testid="gtws-panel">
      <div className="gtws-head">
        <div>
          <div className="gtws-pretitle">Featured event series · WSD AdPartner POC</div>
          <h2 className="gtws-title">Golden Trail World Series 2026</h2>
          <p className="gtws-sub">Trail running's most cinematic circuit — mountain stages, global field, live on YouTube. WSD is amplifying every stop.</p>
        </div>
        <a className="gtws-cta" href="https://www.youtube.com/@GoldenTrailSeries" target="_blank" rel="noopener noreferrer" data-testid="gtws-watch-btn">Watch live on YouTube ↗</a>
      </div>
      <div className="gtws-grid">
        <div className="gtws-col">
          <h3>2026 Race Calendar</h3>
          <ul className="gtws-races">
            {GTWS_RACES.map((r) => (
              <li key={r.name + r.date}>
                <div className="race-date">{r.date}</div>
                <div className="race-body">
                  <div className="race-name">{r.name}</div>
                  <div className="race-meta">{r.country} · {r.tier}</div>
                </div>
                <a className="race-link" href="https://goldentrailseries.com/calendar/" target="_blank" rel="noopener noreferrer">Details ↗</a>
              </li>
            ))}
          </ul>
        </div>
        <div className="gtws-col">
          <h3>Athletes to watch</h3>
          <ul className="gtws-athletes">
            {GTWS_ATHLETES.map((a) => (
              <li key={a.name}>
                <div className="athlete-name">{a.name} <span className="athlete-flag">{a.country}</span></div>
                <div className="athlete-note">{a.note}</div>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 16 }}><AdSlot size="rectangle" network="google" /></div>
        </div>
      </div>
    </section>
  );
}

/* ─── AD PARTNER VIEW ──────────────────────────────────────────────────── */
function AdPartnerView({ onBack }) {
  return (
    <div className="partners" data-testid="adpartner-view">
      <button className="partners-back" onClick={onBack} data-testid="partners-back-btn">← Back to the front page</button>
      <header className="partners-hero">
        <div className="kicker">For publishers, leagues, sponsors & event organisers</div>
        <h1>Become an AdPartner.</h1>
        <p>WSD is the menu, not the kitchen. We curate global sports headlines and send readers straight to your page, full publication, no rewrites, no reframes. Three reasons to plug in.</p>
      </header>
      <div className="pillars">
        <article className="pillar" data-testid="pillar-traffic">
          <div className="pillar-num">01</div>
          <h3>Your ad revenue stays with you</h3>
          <p>Every WSD click opens your article on your domain in a new tab, presented exactly as you published it. We never reframe, never rehost, never paywall-bypass.</p>
        </article>
        <article className="pillar" data-testid="pillar-promote">
          <div className="pillar-num">02</div>
          <h3>Programmatic promotion of your beat</h3>
          <p>Want your trail-running coverage, local football desk or a specific exclusive boosted? Our slotting engine lets AdPartners promote articles or whole publications by sport, region, event or keyword.</p>
        </article>
        <article className="pillar" data-testid="pillar-paas">
          <div className="pillar-num">03</div>
          <h3>Event-driven PaaS (V2 — coming)</h3>
          <p>For niche sports & event organisers: pre-event banners, live-stream embeds during competition, post-event analytics, exclusive podcast and athlete content.</p>
        </article>
      </div>
      <section className="partners-cta">
        <h3>Bring your sport to the front page.</h3>
        <p>Email <a href="mailto:WSD.AdPartner@worldsportdaily.com" className="adp-email"><strong>WSD</strong><span className="adp-dot">·</span><strong>AdPartner</strong>@worldsportdaily.com</a> with your publication, RSS feed, or event series — we'll be in touch within 48 hours.</p>
      </section>
    </div>
  );
}

/* ─── APP ──────────────────────────────────────────────────────────────── */
function App() {
  const [activeSport, setActiveSport] = useState("all");
  const [variant, setVariant] = useState(null);
  const [view, setView] = useState("home");
  const [articles, setArticles] = useState([]);
  const [frontPage, setFrontPage] = useState([]);
  const [scores, setScores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const sport = useMemo(() => SPORTS.find((s) => s.id === activeSport) || SPORTS[0], [activeSport]);

  const loadFrontPage = useCallback(async () => {
    try {
      const r = await axios.get(`${API}/news`, { params: { limit: 30 } });
      setFrontPage(r.data || []);
    } catch { /* noop */ }
  }, []);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 60 };
      if (sport.cat) params.category = sport.cat;
      // Variant takes priority when present; otherwise use the sport's keyword.
      // When sport.cat AND a variant are set (e.g. Cricket + T20), we keep the
      // category filter so we don't leak unrelated headlines into the feed.
      if (variant) params.q = variant;
      else if (sport.q) params.q = sport.q;
      const r = await axios.get(`${API}/news`, { params });
      setArticles(r.data || []);
    } catch { setArticles([]); }
    finally { setLoading(false); }
  }, [sport, variant]);

  const loadScores = useCallback(async () => {
    try { const r = await axios.get(`${API}/scores/live`); setScores(r.data || []); } catch { /* noop */ }
  }, []);

  useEffect(() => { loadFeed(); }, [loadFeed]);
  useEffect(() => { loadFrontPage(); }, [loadFrontPage]);
  useEffect(() => { loadScores(); const id = setInterval(loadScores, 60_000); return () => clearInterval(id); }, [loadScores]);

  const registerClick = async (a) => { try { await axios.post(`${API}/news/click`, { article_id: a.id }); } catch { /* noop */ } };
  const openArticle = (a) => { registerClick(a); window.open(a.url, "_blank", "noopener,noreferrer"); };
  const refresh = async () => {
    setRefreshing(true);
    try { await axios.post(`${API}/news/refresh`); await Promise.all([loadFeed(), loadFrontPage()]); }
    finally { setRefreshing(false); }
  };

  const pickSport = (id) => { setActiveSport(id); setVariant(null); setView("home"); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const pickVariant = (sportId, v) => { setActiveSport(sportId); setVariant(v); setView("home"); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const columns = useMemo(() => {
    const cols = [[], [], []];
    articles.forEach((a, i) => cols[i % 3].push(a));
    return cols;
  }, [articles]);

  const breaking = useMemo(() => frontPage.slice(0, 10), [frontPage]); // eslint-disable-line no-unused-vars
  const featured = useMemo(() => frontPage.slice(0, 2), [frontPage]); // eslint-disable-line no-unused-vars

  const pageTitle = activeSport === "all"
    ? "Top Sports News around the World"
    : `${sport.label} News around the World`;

  return (
    <div className="App">
      <div className="wsd-page">
        <header className="masthead" data-testid="masthead">
          <div className="edition" data-testid="edition">
            Edition · {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · Issue 001
          </div>
          <div className="masthead-lockup" onClick={() => { setView("home"); pickSport("all"); }} style={{ cursor: "pointer" }}>
            <img src="/assets/wsd-globe.png" alt="" aria-hidden="true" className="masthead-globe" data-testid="masthead-globe" />
            <img src="/assets/wsd-wordmark.png" alt="World Sports Daily" className="masthead-wordmark" data-testid="masthead-wordmark" />
          </div>
          <div className="tagline">
            The front page of global sports. Headlines from the publishers that cover the game — delivered straight, no clickbait rewrites.
          </div>
        </header>

        {view === "adpartner" ? (
          <AdPartnerView onBack={() => setView("home")} />
        ) : (
          <>
            {activeSport === "all" && (
              <>
                <LiveTicker scores={scores} />
                {!loading && <TopGlobeSection articles={frontPage} onOpen={openArticle} />}
                <div className="d-topbanner-wrap"><AdSlot size="leaderboard" network="google" /></div>
              </>
            )}

            <SportsReel activeSport={activeSport} onPickSport={pickSport} onPickVariant={pickVariant} />

            {activeSport === "trail" && <GTWSPanel />}

            <section className="d-streamhead" data-testid="streamhead">
              <h2>{pageTitle}</h2>
              <div className="d-streamhead-right">
                {variant && (
                  <span className="variant-chip" data-testid="variant-chip">
                    {variant}
                    <button onClick={() => setVariant(null)} aria-label="Clear variant" data-testid="variant-clear">✕</button>
                  </span>
                )}
                <span className="d-streamhead-accent">Updated every 20 min · open in source</span>
              </div>
            </section>

            {loading ? (
              <div className="h-layout">
                {[0, 1, 2].map((c) => (
                  <div key={c} className="h-column">
                    {[...Array(10)].map((_, i) => <div key={i} className="d-skel" />)}
                  </div>
                ))}
              </div>
            ) : articles.length === 0 ? (
              <div className="empty" data-testid="empty-state">
                No headlines yet for {sport.label}{variant ? ` · ${variant}` : ""}. Try Pull Latest or pick another sport.
              </div>
            ) : (
              <div className="h-layout" data-testid="story-grid">
                <NewsColumn articles={columns[0]} columnIndex={0} onOpen={openArticle} header="Headlines" />
                <NewsColumn articles={columns[1]} columnIndex={1} onOpen={openArticle} header="More from the wire" />
                <NewsColumn articles={columns[2]} columnIndex={2} onOpen={openArticle} header="Also worth a read" />
              </div>
            )}

            <div className="d-bottombanner-wrap"><AdSlot size="billboard" network="microsoft" /></div>
          </>
        )}

        <footer className="foot" data-testid="footer">
          <span>© World Sports Daily — Aggregated from public RSS, links open on the publisher's own page.</span>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="refresh-btn" onClick={() => setView(view === "adpartner" ? "home" : "adpartner")} data-testid="adpartner-link">
              {view === "adpartner" ? "Back to front page" : "Become an AdPartner"}
            </button>
            {view === "home" && (
              <button className="refresh-btn" onClick={refresh} disabled={refreshing} data-testid="refresh-btn">
                {refreshing ? "Refreshing…" : "Pull latest"}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
