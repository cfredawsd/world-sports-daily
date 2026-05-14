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

const timeAgo = (iso) => {
  if (!iso) return "";
  const diff = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${Math.round(diff)}s ago`;
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h ago`;
  return `${Math.round(diff / 86400)}d ago`;
};

function LiveTicker({ scores }) {
  const items = useMemo(() => {
    if (!scores || !scores.length) return [];
    return [...scores, ...scores]; // duplicate for seamless scroll
  }, [scores]);

  return (
    <div className="live-ticker" data-testid="live-ticker">
      <div className="live-badge">
        <span className="live-dot" />
        <span>Live Now</span>
      </div>
      <div className="live-viewport">
        <div className="live-track">
          {items.length === 0 ? (
            <span>Pulling live scores…</span>
          ) : (
            items.map((s, i) => (
              <span key={i}>
                <span className="league">{s.league}</span>
                {s.home} {s.score} {s.away} • {s.status}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function StoryCard({ article, rank, featured, mostVisited, onClick }) {
  return (
    <article
      className={`story-card${featured ? " featured" : ""}`}
      data-testid={`story-card-${article.id}`}
      onClick={() => onClick(article)}
    >
      {mostVisited && <div className="most-visited-pill">Most visited</div>}
      <div className="story-rank">
        <span>{rank}</span>
      </div>
      <div className="story-body">
        <div className="story-tag">
          {article.tag} {article.clicks_24h > 0 && `• ${article.clicks_24h} reads`}
        </div>
        <div className="story-headline">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`story-link-${article.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onClick(article);
            }}
          >
            {article.headline}
          </a>
        </div>
        <div className="story-meta">
          {article.source} • {timeAgo(article.published_at)}
        </div>
      </div>
      <div
        className="story-thumb"
        style={{ backgroundImage: `url('${article.image}')` }}
      />
    </article>
  );
}

function MiniStory({ article, rank, onClick }) {
  return (
    <div
      className="mini-story"
      onClick={() => onClick(article)}
      data-testid={`mini-story-${article.id}`}
    >
      <div className="mini-rank">{rank}</div>
      <div>
        <div className="mini-headline">{article.headline}</div>
        <div className="mini-meta">
          {article.source} • {timeAgo(article.published_at)}
        </div>
      </div>
    </div>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState("all");
  const [articles, setArticles] = useState([]);
  const [mostVisited, setMostVisited] = useState([]);
  const [scores, setScores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadFeed = useCallback(async (tab) => {
    setLoading(true);
    try {
      const params = tab === "all" ? {} : { category: tab };
      const [feed, mv] = await Promise.all([
        axios.get(`${API}/news`, { params }),
        axios.get(`${API}/news/most-visited`, { params: { limit: 5 } }),
      ]);
      setArticles(feed.data || []);
      setMostVisited(mv.data || []);
    } catch (err) {
      console.error("Failed to load feed", err);
      setArticles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadScores = useCallback(async () => {
    try {
      const r = await axios.get(`${API}/scores/live`);
      setScores(r.data || []);
    } catch (e) {
      console.error("scores failed", e);
    }
  }, []);

  useEffect(() => {
    loadFeed(activeTab);
  }, [activeTab, loadFeed]);

  useEffect(() => {
    loadScores();
    const id = setInterval(loadScores, 60_000);
    return () => clearInterval(id);
  }, [loadScores]);

  const registerClick = async (article) => {
    try {
      await axios.post(`${API}/news/click`, { article_id: article.id });
    } catch (e) {
      // non-blocking
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await axios.post(`${API}/news/refresh`);
      await loadFeed(activeTab);
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing(false);
    }
  };

  const columnTitle = useMemo(() => {
    if (activeTab === "all") return "Live Stream";
    const t = TABS.find((x) => x.id === activeTab);
    return t ? `${t.label} Stream` : "Stream";
  }, [activeTab]);

  return (
    <div className="App">
      <div className="wsd-page">
        <header className="masthead" data-testid="masthead">
          <div className="edition" data-testid="edition">
            Edition · {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · Issue 001
          </div>
          <div className="masthead-lockup">
            <img
              src="/assets/wsd-globe.png"
              alt=""
              aria-hidden="true"
              className="masthead-globe"
              data-testid="masthead-globe"
            />
            <img
              src="/assets/wsd-wordmark.png"
              alt="World Sports Daily"
              className="masthead-wordmark"
              data-testid="masthead-wordmark"
            />
          </div>
          <div className="tagline">
            The front page of global sports. Headlines from the publishers that
            cover the game — delivered straight, no clickbait rewrites.
          </div>
        </header>

        <LiveTicker scores={scores} />

        <nav className="tabs" data-testid="tabs-nav">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`tab-btn${activeTab === t.id ? " active" : ""}`}
              onClick={() => setActiveTab(t.id)}
              data-testid={`tab-${t.id}`}
            >
              {t.label}
              {t.newBadge && <span className="new-badge">NEW</span>}
            </button>
          ))}
        </nav>

        <section className="intro-strip">
          <div>
            <div className="intro-main">
              Scan the world's sports headlines in seconds.
            </div>
            <div className="intro-sub">
              Click any story to jump straight to the original publisher. Fresh
              feed every 20 minutes across {TABS.length - 1} sports.
            </div>
          </div>
          <div className="intro-pill">Sports News Aggregator</div>
        </section>

        <div className="layout">
          {/* LEFT: Most Visited 24h */}
          <aside data-testid="sidebar-left">
            <div className="widget">
              <h3>Most Visited · 24h</h3>
              {mostVisited.length === 0 ? (
                <div className="empty">Tracking starts with the first click.</div>
              ) : (
                mostVisited.map((a, i) => (
                  <MiniStory
                    key={a.id}
                    article={a}
                    rank={i + 1}
                    onClick={(art) => {
                      registerClick(art);
                      window.open(art.url, "_blank", "noopener,noreferrer");
                    }}
                  />
                ))
              )}
            </div>

            <div className="ad-card">
              <div>
                <div className="ad-label">Advertisement</div>
                <div>Reach fans where they discover what to watch next.</div>
              </div>
              <div className="pill">Reserve slot</div>
            </div>
          </aside>

          {/* CENTER: main stream */}
          <main data-testid="main-stream">
            <div className="column-title">
              {columnTitle}
              <span className="accent">Updated every 20 min</span>
            </div>

            {loading ? (
              <div className="stream">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="skeleton" />
                ))}
              </div>
            ) : articles.length === 0 ? (
              <div className="empty">
                No stories yet. The feeds are still warming up — try the refresh
                button below.
              </div>
            ) : (
              <div className="stream">
                {articles.slice(0, 15).map((a, i) => (
                  <div key={a.id}>
                    <StoryCard
                      article={a}
                      rank={i + 1}
                      featured={i === 0}
                      mostVisited={i === 0 && a.clicks_24h > 0}
                      onClick={(art) => {
                        registerClick(art);
                        window.open(art.url, "_blank", "noopener,noreferrer");
                      }}
                    />
                    {i === 2 && (
                      <div className="ad-card" style={{ marginTop: 14 }}>
                        <div>
                          <div className="ad-label">Advertisement</div>
                          <div>Premium placement for global sports brands.</div>
                        </div>
                        <div className="pill">Target fans</div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </main>

          {/* RIGHT: Trending tags / extras */}
          <aside data-testid="sidebar-right">
            <div className="widget">
              <h3>Right Now</h3>
              {articles.slice(15, 20).map((a, i) => (
                <MiniStory
                  key={a.id}
                  article={a}
                  rank={i + 1}
                  onClick={(art) => {
                    registerClick(art);
                    window.open(art.url, "_blank", "noopener,noreferrer");
                  }}
                />
              ))}
              {articles.slice(15, 20).length === 0 && !loading && (
                <div className="empty">More stories incoming.</div>
              )}
            </div>

            <div className="widget">
              <h3>Sources</h3>
              <div style={{ fontSize: 12, lineHeight: 1.7, color: "var(--muted)" }}>
                ESPN · BBC Sport · Guardian · Sky Sports · CBS · Yahoo · Runner's
                World · iRunFar · Autosport · Dot Esports · and more.
              </div>
            </div>
          </aside>
        </div>

        <footer className="foot" data-testid="footer">
          <span>© World Sports Daily — Headlines aggregated from public RSS feeds.</span>
          <button
            className="refresh-btn"
            onClick={refresh}
            disabled={refreshing}
            data-testid="refresh-btn"
          >
            {refreshing ? "Refreshing…" : "Pull latest"}
          </button>
        </footer>
      </div>
    </div>
  );
}

export default App;
