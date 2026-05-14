import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "@/App.css";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const TABS = [
  { id: "all", label: "All" },
  { id: "football", label: "Football" },
  { id: "basketball", label: "Basketball", newBadge: true },
  { id: "soccer", label: "Soccer" },
  { id: "running", label: "Running" },
  { id: "trail", label: "Trail" },
  { id: "motorsports", label: "Motorsports" },
  { id: "esports", label: "Esports" },
  { id: "niche", label: "Niche Rising" },
];

// Scraped from goldentrailseries.com/calendar — 2026 season trial data.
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

/* ─── AD SLOTS ─────────────────────────────────────────────────────────────
   Sized to standard IAB units so we can drop in Google AdSense / Microsoft
   Advertising tags later without re-flowing the layout. */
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
    <div
      className={`adslot adslot-${size}`}
      style={{ maxWidth: s.w, aspectRatio: `${s.w} / ${s.h}` }}
      data-testid={`adslot-${size}`}
    >
      <div className="adslot-inner">
        <div className="adslot-label">Advertisement · {netLabel}</div>
        <div className="adslot-size">{s.label}</div>
      </div>
    </div>
  );
}

/* ─── DENSE STORY LINK (Liberty-Daily style) ───────────────────────────── */
function StoryLink({ article, withThumb, emphasis, onClick }) {
  return (
    <div
      className={`d-link${emphasis ? " emphasis" : ""}`}
      data-testid={`story-link-${article.id}`}
      onClick={() => onClick(article)}
    >
      {withThumb && (
        <div
          className="d-thumb"
          style={{ backgroundImage: `url('${article.image}')` }}
          aria-hidden="true"
        />
      )}
      <a
        href={article.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => { e.stopPropagation(); onClick(article); }}
      >
        {article.headline}
      </a>
      <div className="d-source">
        {article.source}{article.clicks_24h > 0 && ` · ${article.clicks_24h} reads`}
      </div>
    </div>
  );
}

function ColumnGroup({ articles, columnIndex, onOpen }) {
  // Split this column's articles into groups of 5 with ads between groups.
  const groups = [];
  for (let i = 0; i < articles.length; i += 5) groups.push(articles.slice(i, i + 5));
  return (
    <div className={`d-column d-column-${columnIndex + 1}`} data-testid={`column-${columnIndex + 1}`}>
      {groups.map((grp, gi) => (
        <div key={gi}>
          <div className="d-group">
            {grp.map((a, idx) => (
              <StoryLink
                key={a.id}
                article={a}
                withThumb={idx === 2}            // one thumb per group for visual rhythm
                emphasis={a.clicks_24h >= 3}      // red emphasis when "hot"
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

/* ─── TOP BREAKING STRIP & FEATURED 2-UP ───────────────────────────────── */
function BreakingStrip({ articles, onOpen }) {
  const items = articles.slice(0, 10);
  if (!items.length) return null;
  return (
    <div className="d-breaking" data-testid="breaking-strip">
      {items.map((a, i) => (
        <a
          key={a.id}
          href={a.url}
          target="_blank"
          rel="noopener noreferrer"
          className={i % 4 === 0 ? "hot" : ""}
          onClick={(e) => { e.stopPropagation(); onOpen(a); }}
        >
          {a.headline}
        </a>
      ))}
    </div>
  );
}

function FeaturedTwoUp({ articles, onOpen }) {
  const feats = articles.slice(0, 2);
  if (feats.length < 2) return null;
  return (
    <div className="d-featured" data-testid="featured-2up">
      {feats.map((a) => (
        <article
          key={a.id}
          className="d-feat"
          onClick={() => onOpen(a)}
          data-testid={`featured-${a.id}`}
        >
          <div className="d-feat-img" style={{ backgroundImage: `url('${a.image}')` }} />
          <div className="d-feat-headline">
            <a
              href={a.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => { e.stopPropagation(); onOpen(a); }}
            >
              {a.headline}
            </a>
          </div>
          <div className="d-feat-meta">{a.source} · {timeAgo(a.published_at)}</div>
        </article>
      ))}
    </div>
  );
}

/* ─── GTWS POC PANEL (Trail tab) ───────────────────────────────────────── */
function GTWSPanel() {
  return (
    <section className="gtws-panel" data-testid="gtws-panel">
      <div className="gtws-head">
        <div>
          <div className="gtws-pretitle">Featured event series · WSD AdPartner POC</div>
          <h2 className="gtws-title">Golden Trail World Series 2026</h2>
          <p className="gtws-sub">
            Trail running's most cinematic circuit — mountain stages, global field, live on YouTube. WSD is amplifying every stop.
          </p>
        </div>
        <a className="gtws-cta" href="https://www.youtube.com/@GoldenTrailSeries" target="_blank" rel="noopener noreferrer" data-testid="gtws-watch-btn">
          Watch live on YouTube ↗
        </a>
      </div>
      <div className="gtws-grid">
        <div className="gtws-col">
          <h3>2026 Race Calendar</h3>
          <ul className="gtws-races">
            {GTWS_RACES.map((r) => (
              <li key={r.name + r.date} data-testid={`gtws-race-${r.name.replace(/\W+/g, "-").toLowerCase()}`}>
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
          <div style={{ marginTop: 16 }}>
            <AdSlot size="rectangle" network="google" />
          </div>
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
        <p>
          WSD is the menu, not the kitchen. We curate global sports headlines and send readers straight to your page,
          full publication, no rewrites, no reframes. Three reasons to plug in.
        </p>
      </header>
      <div className="pillars">
        <article className="pillar" data-testid="pillar-traffic">
          <div className="pillar-num">01</div>
          <h3>Your ad revenue stays with you</h3>
          <p>
            Every WSD click opens your article on your domain in a new tab, presented exactly as you published it.
            We never reframe, never rehost, never paywall-bypass. Just a steady, qualified pipe of sports-hungry readers
            into your inventory.
          </p>
        </article>
        <article className="pillar" data-testid="pillar-promote">
          <div className="pillar-num">02</div>
          <h3>Programmatic promotion of your beat</h3>
          <p>
            Want your trail-running coverage, local football desk or a specific exclusive boosted? Our slotting engine
            lets AdPartners promote articles or whole publications by sport, region, event, or keyword.
          </p>
        </article>
        <article className="pillar" data-testid="pillar-paas">
          <div className="pillar-num">03</div>
          <h3>Event-driven PaaS (V2 — coming)</h3>
          <p>
            For niche sports & event organisers: pre-event banners, live-stream embeds during competition,
            post-event analytics, exclusive podcast and athlete content. We turn underviewed events into measurable
            economic engines.
          </p>
        </article>
      </div>
      <section className="partners-cta">
        <h3>Bring your sport to the front page.</h3>
        <p>
          Email <a href="mailto:WSD.AdPartner@worldsportdaily.com" className="adp-email"><strong>WSD</strong><span className="adp-dot">·</span><strong>AdPartner</strong>@worldsportdaily.com</a> with your
          publication, RSS feed, or event series — we'll be in touch within 48 hours.
        </p>
      </section>
    </div>
  );
}

/* ─── APP ──────────────────────────────────────────────────────────────── */
function App() {
  const [activeTab, setActiveTab] = useState("all");
  const [view, setView] = useState("home");
  const [articles, setArticles] = useState([]);
  const [frontPage, setFrontPage] = useState([]);  // always-global, drives breaking + featured
  const [scores, setScores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadFrontPage = useCallback(async () => {
    try {
      const r = await axios.get(`${API}/news`, { params: { limit: 30 } });
      setFrontPage(r.data || []);
    } catch { /* noop */ }
  }, []);

  const loadFeed = useCallback(async (tab) => {
    setLoading(true);
    try {
      const params = tab === "all" ? { limit: 60 } : { category: tab, limit: 60 };
      const r = await axios.get(`${API}/news`, { params });
      setArticles(r.data || []);
    } catch { setArticles([]); }
    finally { setLoading(false); }
  }, []);

  const loadScores = useCallback(async () => {
    try { const r = await axios.get(`${API}/scores/live`); setScores(r.data || []); } catch { /* noop */ }
  }, []);

  useEffect(() => { loadFeed(activeTab); }, [activeTab, loadFeed]);
  useEffect(() => { loadFrontPage(); }, [loadFrontPage]);
  useEffect(() => { loadScores(); const id = setInterval(loadScores, 60_000); return () => clearInterval(id); }, [loadScores]);

  const registerClick = async (a) => { try { await axios.post(`${API}/news/click`, { article_id: a.id }); } catch { /* noop */ } };
  const openArticle = (a) => { registerClick(a); window.open(a.url, "_blank", "noopener,noreferrer"); };
  const refresh = async () => {
    setRefreshing(true);
    try {
      await axios.post(`${API}/news/refresh`);
      await Promise.all([loadFeed(activeTab), loadFrontPage()]);
    } finally { setRefreshing(false); }
  };

  /* Split tab-filtered articles across 3 columns. */
  const columns = useMemo(() => {
    const cols = [[], [], []];
    articles.forEach((a, i) => cols[i % 3].push(a));
    return cols;
  }, [articles]);

  /* Breaking + featured always come from the global front page, independent of tab. */
  const breaking = useMemo(() => frontPage.slice(0, 10), [frontPage]);
  const featured = useMemo(() => frontPage.slice(0, 2), [frontPage]);

  return (
    <div className="App">
      <div className="wsd-page">
        <header className="masthead" data-testid="masthead">
          <div className="edition" data-testid="edition">
            Edition · {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · Issue 001
          </div>
          <div className="masthead-lockup" onClick={() => setView("home")} style={{ cursor: "pointer" }}>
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
            <LiveTicker scores={scores} />

            {!loading && <BreakingStrip articles={breaking} onOpen={openArticle} />}

            <div className="d-topbanner-wrap"><AdSlot size="leaderboard" network="google" /></div>

            {!loading && <FeaturedTwoUp articles={featured} onOpen={openArticle} />}

            <nav className="tabs" data-testid="tabs-nav">
              {TABS.map((t) => (
                <button key={t.id} className={`tab-btn${activeTab === t.id ? " active" : ""}`} onClick={() => setActiveTab(t.id)} data-testid={`tab-${t.id}`}>
                  {t.label}{t.newBadge && <span className="new-badge">NEW</span>}
                </button>
              ))}
            </nav>

            {activeTab === "trail" && <GTWSPanel />}

            <section className="d-streamhead">
              <h2>{activeTab === "all" ? "Live Stream" : `${TABS.find((t) => t.id === activeTab)?.label} Stream`}</h2>
              <span className="d-streamhead-accent">Updated every 20 min · click any headline to open the source page</span>
            </section>

            {loading ? (
              <div className="d-layout">
                {[0, 1, 2].map((c) => (
                  <div key={c} className="d-column">
                    {[...Array(8)].map((_, i) => <div key={i} className="d-skel" />)}
                  </div>
                ))}
              </div>
            ) : articles.length === 0 ? (
              <div className="empty">No stories yet — try Pull Latest.</div>
            ) : (
              <div className="d-layout" data-testid="story-grid">
                {columns.map((col, idx) => (
                  <ColumnGroup key={idx} articles={col} columnIndex={idx} onOpen={openArticle} />
                ))}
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
