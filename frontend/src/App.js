import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "@/App.css";
import {
  EditorLoginView,
  CommandCenterView,
  SourcesDashboardView,
  getEditorToken,
} from "./EditorialStaff";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

/* Sports catalog — backend `cat` is one of our 8 ingested categories;
   `q` is a keyword filter applied when the category doesn't have a dedicated
   feed yet (BBC Sport / Guardian general feeds carry the headlines). */
const SPORTS = [
  { id: "all", label: "All", cat: null, q: null, variants: [] },
  { id: "soccer", label: "Soccer", cat: "soccer", q: null,
    variants: ["Outdoor 11-a-side", "Futsal", "Beach Soccer", "Indoor", "Women's", "Youth"] },
  { id: "cricket", label: "Cricket", cat: "cricket", q: null,
    variants: ["Test", "One Day", "T20", "The Hundred", "Women's", "Beach Cricket", "IPL"] },
  { id: "basketball", label: "Basketball", cat: "basketball", q: null, newBadge: true,
    variants: ["5v5", "3x3", "Streetball", "Wheelchair", "Women's", "Youth"] },
  { id: "hockey", label: "Hockey", cat: "hockey", q: null,
    variants: ["Field Hockey", "Ice Hockey", "Roller Hockey", "Street Hockey", "Indoor"] },
  { id: "tennis", label: "Tennis", cat: "tennis", q: null,
    variants: ["Hard Court", "Clay", "Grass", "Doubles", "Wheelchair", "Paddle Tennis"] },
  { id: "volleyball", label: "Volleyball", cat: "volleyball", q: null,
    variants: ["Indoor 6v6", "Beach Volleyball", "Sitting Volleyball", "Snow Volleyball"] },
  { id: "tabletennis", label: "Table Tennis", cat: "tabletennis", q: null,
    variants: ["Singles", "Doubles", "Team", "Para Table Tennis"] },
  { id: "baseball", label: "Baseball", cat: "baseball", q: null,
    variants: ["MLB-style", "Softball", "Baseball5", "Youth", "Women's"] },
  { id: "rugby", label: "Rugby", cat: "rugby", q: null,
    variants: ["Rugby Union", "Rugby League", "Rugby Sevens", "Touch Rugby", "Wheelchair"] },
  { id: "golf", label: "Golf", cat: "golf", q: null,
    variants: ["Stroke Play", "Match Play", "Scramble", "Topgolf", "Mini Golf"] },
  { id: "football", label: "American Football", cat: "football", q: null,
    variants: ["NFL", "College", "Flag Football", "Arena", "Women's"] },
  { id: "badminton", label: "Badminton", cat: "badminton", q: null,
    variants: ["Singles", "Doubles", "Mixed Doubles", "Para Badminton"] },
  { id: "boxing", label: "Boxing", cat: "boxing", q: null,
    variants: ["Professional", "Amateur", "Olympic", "Kickboxing", "Muay Thai"] },
  { id: "running", label: "Running", cat: "running", q: null,
    variants: ["Trail", "Road", "Mountain", "Track & Field", "Ultra", "Triathlon", "Cross Country", "Marathon"] },
  { id: "trail", label: "Trail", cat: "trail", q: null,
    variants: ["GTWS", "UTMB", "Ultra 50K+", "Vertical K"] },
  { id: "swimming", label: "Swimming", cat: "swimming", q: null,
    variants: ["Pool", "Open Water", "Synchronized", "Diving", "Water Polo"] },
  { id: "cycling", label: "Cycling", cat: "cycling", q: null,
    variants: ["Road", "Mountain Bike", "Track", "BMX", "Cyclocross", "Gravel", "E-Bike"] },
  { id: "motorsports", label: "Motor Sports", cat: "motorsports", q: null,
    variants: ["Formula 1", "MotoGP", "NASCAR", "Rally", "IndyCar", "Drag Racing"] },
  { id: "wrestling", label: "Wrestling", cat: "wrestling", q: null,
    variants: ["Freestyle", "Greco-Roman", "Folkstyle", "Pro Wrestling", "Beach Wrestling"] },
  { id: "mma", label: "MMA", cat: "mma", q: null,
    variants: ["UFC", "ONE Championship", "Bellator", "Amateur", "Women's"] },
  { id: "esports", label: "Esports", cat: "esports", q: null,
    variants: ["League of Legends", "Valorant", "CS2", "Dota 2", "Fortnite", "PUBG", "Mobile Legends", "Drone Racing", "Halo / Xbox"] },
  { id: "handball", label: "Handball", cat: "handball", q: null,
    variants: ["Team Handball", "Beach Handball", "Para Handball"] },
  { id: "gymnastics", label: "Gymnastics", cat: "gymnastics", q: null,
    variants: ["Artistic", "Rhythmic", "Trampoline", "Acrobatic", "Power Tumbling"] },
  { id: "skiing", label: "Skiing / Snowboarding", cat: "skiing", q: null,
    variants: ["Alpine Skiing", "Freestyle", "Cross-Country", "Snowboarding", "Biathlon"] },
  { id: "surfing", label: "Surfing", cat: "surfing", q: null,
    variants: ["Shortboard", "Longboard", "Big Wave", "Stand-Up Paddle", "Bodyboarding"] },
  { id: "martial", label: "Martial Arts", cat: "martial", q: null,
    variants: ["Karate", "Taekwondo", "Judo", "Jiu-Jitsu", "Kung Fu", "Aikido", "Kickboxing"] },
  { id: "marathon", label: "Marathons", cat: "marathon", q: null, newBadge: true,
    variants: ["World Majors", "Berlin", "London", "Boston", "New York", "Chicago", "Tokyo", "Sydney", "Paris", "Tokyo", "Half Marathon"] },
];

/* World Marathon Majors + headline international marathons. Sourced from
   the user's content-DB spreadsheet (May 15). Dates are 2026 editions. */
const MARATHON_RACES = [
  { date: "Apr 20", name: "Boston Marathon", country: "🇺🇸 USA", tier: "World Major", url: "https://www.baa.org" },
  { date: "Apr 26", name: "TCS London Marathon", country: "🇬🇧 UK", tier: "World Major", url: "https://www.tcslondonmarathon.com" },
  { date: "Sep 21", name: "BMW Berlin Marathon", country: "🇩🇪 Germany", tier: "World Major", url: "https://www.bmw-berlin-marathon.com" },
  { date: "Oct 12", name: "Bank of America Chicago Marathon", country: "🇺🇸 USA", tier: "World Major", url: "https://www.chicagomarathon.com" },
  { date: "Nov 02", name: "TCS New York City Marathon", country: "🇺🇸 USA", tier: "World Major", url: "https://www.nyrr.org" },
  { date: "Mar 01", name: "Tokyo Marathon", country: "🇯🇵 Japan", tier: "World Major", url: "https://www.marathon.tokyo" },
  { date: "Aug 31", name: "TCS Sydney Marathon", country: "🇦🇺 Australia", tier: "World Major Candidate", url: "https://www.tcssydneymarathon.com" },
  { date: "Oct 19", name: "Cape Town Marathon", country: "🇿🇦 South Africa", tier: "World Major Candidate", url: "https://www.capetownmarathon.com" },
  { date: "Dec 06", name: "Valencia Marathon", country: "🇪🇸 Spain", tier: "International", url: "https://www.valenciaciudaddelrunning.com" },
  { date: "Apr 12", name: "Schneider Electric Paris Marathon", country: "🇫🇷 France", tier: "International", url: "https://www.schneiderelectricparismarathon.com" },
  { date: "Mar 22", name: "Rome Marathon", country: "🇮🇹 Italy", tier: "International", url: "https://www.maratonadiroma.it" },
  { date: "Apr 19", name: "Hamburg Marathon", country: "🇩🇪 Germany", tier: "International", url: "https://www.hamburg-marathon.de" },
  { date: "Apr 05", name: "NN Rotterdam Marathon", country: "🇳🇱 Netherlands", tier: "International", url: "https://www.rotterdammarathon.com" },
  { date: "Oct 18", name: "Manchester Marathon", country: "🇬🇧 UK", tier: "International", url: "https://www.manchestermarathon.com" },
  { date: "Nov 29", name: "Shanghai Marathon", country: "🇨🇳 China", tier: "International", url: "https://www.shanghaimarathon.com" },
  { date: "Mar 15", name: "Seoul Marathon", country: "🇰🇷 South Korea", tier: "International", url: "https://www.seoul-marathon.com" },
  { date: "Feb 22", name: "Osaka Marathon", country: "🇯🇵 Japan", tier: "International", url: "https://www.osaka-marathon.com" },
  { date: "Jun 14", name: "Rio Marathon", country: "🇧🇷 Brazil", tier: "International", url: "https://www.maratonadorio.com" },
  { date: "Mar 15", name: "Los Angeles Marathon", country: "🇺🇸 USA", tier: "International", url: "https://www.lamarathon.com" },
  { date: "Oct 18", name: "Toronto Waterfront Marathon", country: "🇨🇦 Canada", tier: "International", url: "https://www.torontowaterfrontmarathon.com" },
  { date: "Oct 11", name: "Maratona de Lisboa", country: "🇵🇹 Portugal", tier: "International", url: "https://www.maratonadelisboa.com" },
  { date: "Jan 18", name: "Tata Mumbai Marathon", country: "🇮🇳 India", tier: "International", url: "https://www.tatamumbaimarathon.com" },
  { date: "Apr 26", name: "EDP Madrid Marathon", country: "🇪🇸 Spain", tier: "International", url: "https://www.madrid-marathon.com" },
  { date: "Jun 06", name: "ASICS Stockholm Marathon", country: "🇸🇪 Sweden", tier: "International", url: "https://www.stockholmmarathon.se" },
  { date: "Apr 12", name: "Vienna City Marathon", country: "🇦🇹 Austria", tier: "International", url: "https://www.viennacitymarathon.com" },
  { date: "Oct 25", name: "Dublin Marathon", country: "🇮🇪 Ireland", tier: "International", url: "https://www.dublinmarathon.ie" },
  { date: "Nov 01", name: "Beijing Marathon", country: "🇨🇳 China", tier: "International", url: "https://www.beijingmarathon.com" },
  { date: "Dec 13", name: "Honolulu Marathon", country: "🇺🇸 USA", tier: "International", url: "https://www.honolulumarathon.org" },
  { date: "Apr 05", name: "Maratón de Santiago", country: "🇨🇱 Chile", tier: "International", url: "https://www.maratondesantiago.com" },
  { date: "Dec 07", name: "Standard Chartered Singapore Marathon", country: "🇸🇬 Singapore", tier: "International", url: "https://www.singaporemarathon.com" },
  { date: "Sep 27", name: "Copenhagen Marathon", country: "🇩🇰 Denmark", tier: "International", url: "https://www.copenhagenmarathon.dk" },
  { date: "Oct 25", name: "Addis Ababa Marathon", country: "🇪🇹 Ethiopia", tier: "International", url: "https://www.addismarathon.com" },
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
    skyscraper: { w: 160, h: 600, label: "160 × 600 Wide Skyscraper" },
    flag: { w: 200, h: 192, label: "200 × 192 Masthead Flag" },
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
        {article.why_matters && (
          <div className="h-why" data-testid={`why-${article.id}`}>
            <span className="h-why-tag">Why it matters</span> {article.why_matters}
          </div>
        )}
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
        <span className="globe-top-accent">Live · refreshed every 12 hours</span>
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

/* ─── FEATURED EVENTS PANEL — data-driven (replaces hardcoded GTWS) ───── */
function FeaturedEventsPanel({ events }) {
  if (!events || events.length === 0) return null;
  return (
    <>
      {events.map((ev) => (
        <section
          key={ev.id}
          className={`gtws-panel${ev.is_partner ? " gtws-partner" : ""}`}
          data-testid={`featured-event-${ev.id}`}
        >
          <div className="gtws-head">
            <div>
              <div className="gtws-pretitle">{ev.pretitle}</div>
              <h2 className="gtws-title">{ev.title}</h2>
              <p className="gtws-sub">{ev.sub}</p>
            </div>
            <a
              className="gtws-cta"
              href={ev.cta_url}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`featured-event-cta-${ev.id}`}
            >{ev.cta_label}</a>
          </div>
          <div className="gtws-grid">
            <div className="gtws-col">
              <h3>{ev.calendar_title}</h3>
              <ul className="gtws-races">
                {ev.calendar.map((r) => (
                  <li key={(r.name || "") + (r.date || "")}>
                    <div className="race-date">{r.date}</div>
                    <div className="race-body">
                      <div className="race-name">{r.name}</div>
                      <div className="race-meta">{r.country}{r.tier ? ` · ${r.tier}` : ""}</div>
                    </div>
                    {r.url && (
                      <a
                        className="race-link"
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`featured-race-link-${ev.id}-${(r.name || "").replace(/\W+/g, "-").toLowerCase()}`}
                      >Details ↗</a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="gtws-col">
              <h3>{ev.athletes_title}</h3>
              <ul className="gtws-athletes">
                {ev.athletes.map((a) => (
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
      ))}
    </>
  );
}

/* ─── TRENDING STRIP — top-3 most-clicked in current sport (24h) ──────── */
function TrendingStrip({ articles, sportLabel, onOpen }) {
  if (!articles || articles.length === 0) return null;
  const top3 = articles.slice(0, 3);
  return (
    <section className="trending-strip" data-testid="trending-strip">
      <div className="trending-head">
        <span className="trending-badge">🔥 Trending in {sportLabel}</span>
        <span className="trending-sub">Top clicks · last 24h</span>
      </div>
      <div className="trending-list">
        {top3.map((a, i) => (
          <button
            key={a.id}
            type="button"
            className="trending-item"
            onClick={() => onOpen(a)}
            data-testid={`trending-item-${i + 1}`}
          >
            <span className="trending-rank">{i + 1}</span>
            <span className="trending-title">{a.headline}</span>
            <span className="trending-meta">
              {a.source}{a.clicks_24h > 0 ? ` · ${a.clicks_24h} clicks` : ""}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ─── MARATHONS PANEL ─── 2026 World Marathon Majors + global calendar.
   Renders when the Marathons tab is active. */
function MarathonsPanel() {
  // Sort by month/day (treat MMM DD strings as comparable via index)
  const sorted = [...MARATHON_RACES].sort((a, b) => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const parse = (s) => {
      const [m, d] = s.split(" ");
      return months.indexOf(m) * 31 + parseInt(d, 10);
    };
    return parse(a.date) - parse(b.date);
  });
  const majors = sorted.filter((r) => r.tier.startsWith("World Major"));
  const intl = sorted.filter((r) => !r.tier.startsWith("World Major"));
  return (
    <section className="gtws-panel marathons-panel" data-testid="marathons-panel">
      <div className="gtws-head">
        <div>
          <div className="gtws-pretitle">Featured event series · 26.2 miles</div>
          <h2 className="gtws-title">World Marathon Majors · 2026 Calendar</h2>
          <p className="gtws-sub">The six majors plus the international circuit — from Tokyo and Boston to Cape Town and Mumbai. Every link goes to the race's own page.</p>
        </div>
        <a className="gtws-cta" href="https://www.worldmarathonmajors.com" target="_blank" rel="noopener noreferrer" data-testid="marathons-wmm-btn">World Marathon Majors ↗</a>
      </div>
      <div className="gtws-grid">
        <div className="gtws-col">
          <h3>🏆 World Marathon Majors (+ Candidates)</h3>
          <ul className="gtws-races">
            {majors.map((r) => (
              <li key={r.name + r.date}>
                <div className="race-date">{r.date}</div>
                <div className="race-body">
                  <div className="race-name">{r.name}</div>
                  <div className="race-meta">{r.country} · {r.tier}</div>
                </div>
                <a className="race-link" href={r.url} target="_blank" rel="noopener noreferrer" data-testid={`marathon-major-link-${r.name.replace(/\W+/g, "-").toLowerCase()}`}>Race site ↗</a>
              </li>
            ))}
          </ul>
        </div>
        <div className="gtws-col">
          <h3>🌍 International Marathon Calendar</h3>
          <ul className="gtws-races">
            {intl.map((r) => (
              <li key={r.name + r.date}>
                <div className="race-date">{r.date}</div>
                <div className="race-body">
                  <div className="race-name">{r.name}</div>
                  <div className="race-meta">{r.country}</div>
                </div>
                <a className="race-link" href={r.url} target="_blank" rel="noopener noreferrer" data-testid={`marathon-intl-link-${r.name.replace(/\W+/g, "-").toLowerCase()}`}>Race site ↗</a>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 16 }}><AdSlot size="rectangle" network="microsoft" /></div>
        </div>
      </div>
    </section>
  );
}

/* ─── BRIEF STRIP (3-col text-only headlines between ticker and Globe) ──
   ADDITIVE: small, no header, no images, just a quick scan of headlines.
   Renders only on home, between LiveTicker and TopGlobeSection. */
function BriefStrip({ articles, onOpenArticle }) {
  const items = (articles || []).slice(0, 12);
  if (items.length === 0) return null;
  const cols = [[], [], []];
  items.forEach((a, i) => cols[i % 3].push(a));
  return (
    <section className="brief-strip" data-testid="brief-strip">
      <div className="brief-grid">
        {cols.map((col, idx) => (
          <div key={idx} className="brief-col" data-testid={`brief-col-${idx + 1}`}>
            {col.map((a, i) => (
              <a
                key={a.id}
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`brief-link${(i + idx) % 3 === 0 ? " hot" : ""}`}
                onClick={(e) => { e.stopPropagation(); onOpenArticle(a); }}
                data-testid={`brief-link-${a.id}`}
              >{a.headline}</a>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}


/* ─── SPORT TEASERS (below NAV, above main news, home only) ─────────────
   Additive: peeks at 9 sports with 2 headlines each so readers can jump
   straight to a sport-specific page. Text only, no thumbnails. */
function SportTeasers({ frontPage, onPickSport, onOpenArticle }) {
  const buckets = useMemo(() => {
    const byCat = {};
    (frontPage || []).forEach((a) => {
      if (!byCat[a.category]) byCat[a.category] = [];
      if (byCat[a.category].length < 2) byCat[a.category].push(a);
    });
    return Object.keys(byCat)
      .map((cat) => {
        const sport = SPORTS.find((s) => s.cat === cat) || { id: cat, label: cat };
        return { cat, sport, articles: byCat[cat] };
      })
      .filter((b) => b.articles.length > 0)
      .slice(0, 9);
  }, [frontPage]);

  if (buckets.length === 0) return null;
  const cols = [[], [], []];
  buckets.forEach((b, i) => cols[i % 3].push(b));

  return (
    <section className="teasers" data-testid="sport-teasers">
      <header className="teasers-head">
        <h2>Front-page teasers · jump to a sport</h2>
        <span className="teasers-accent">Mix of all sports · updated every 12 hours</span>
      </header>
      <div className="teasers-grid">
        {cols.map((col, idx) => (
          <div key={idx} className="teasers-col" data-testid={`teasers-col-${idx + 1}`}>
            {col.map((b) => (
              <div key={b.cat} className="teaser" data-testid={`teaser-${b.sport.id}`}>
                <button
                  className="teaser-sport"
                  onClick={() => onPickSport(b.sport.id)}
                  data-testid={`teaser-sport-${b.sport.id}`}
                >{b.sport.label} →</button>
                <ul className="teaser-list">
                  {b.articles.map((a) => (
                    <li key={a.id}>
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => { e.stopPropagation(); onOpenArticle(a); }}
                        data-testid={`teaser-link-${a.id}`}
                      >{a.headline}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ─── AD PARTNER VIEW (with real signup form) ──────────────────────────── */
const ADPARTNER_TYPES = [
  "Curated promotion (our slotting engine boosts your beat)",
  "Event PaaS (V2 — single-event sponsorship)",
  "Both — let's talk",
];

function AdPartnerView({ onBack, onGoto }) {
  const [showForm, setShowForm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    publication: "",
    contact_name: "",
    email: "",
    role: "",
    website: "",
    rss_url: "",
    sports: [],
    partnership_type: ADPARTNER_TYPES[0],
    message: "",
    consent: false,
  });

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleSport = (s) => setForm((f) => ({
    ...f,
    sports: f.sports.includes(s) ? f.sports.filter((x) => x !== s) : [...f.sports, s],
  }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.consent) { setError("Please acknowledge the Privacy & Terms before submitting."); return; }
    if (!form.publication.trim() || !form.contact_name.trim() || !form.email.trim()) {
      setError("Publication, your name, and email are required."); return;
    }
    setSubmitting(true);
    try {
      const { consent, ...payload } = form;
      await axios.post(`${API}/adpartner/apply`, payload);
      setSubmitted(true);
    } catch (err) {
      setError(err?.response?.data?.detail || "Something went wrong. Please try again or email us directly.");
    } finally { setSubmitting(false); }
  };

  return (
    <div className="partners" data-testid="adpartner-view">
      <button className="partners-back" onClick={onBack} data-testid="partners-back-btn">← Back to the front page</button>
      <header className="partners-hero">
        <div className="kicker">For publishers, leagues, sponsors & event organisers</div>
        <h1>Become an AdPartner.</h1>
        <p>
          WSD is the menu, not the kitchen. We surface and lift your headlines — we never rewrite them, never reframe
          your page in an iframe, never strip your ad inventory. Every click sends a reader straight to your publication,
          full page, exactly as you published it. Three reasons to partner up.
        </p>
      </header>

      <div className="pillars">
        <article className="pillar" data-testid="pillar-traffic">
          <div className="pillar-num">01</div>
          <h3>Your traffic. Your ad revenue. Your IP.</h3>
          <p>
            We pull only the title, image and link from your RSS feed — never the article body. Every click opens your
            site in a new tab, your ads, your subscribers, your relationship with the fan. WSD lifts your visibility;
            you keep the economics.
          </p>
        </article>
        <article className="pillar" data-testid="pillar-promote">
          <div className="pillar-num">02</div>
          <h3>Programmatic promotion of your beat</h3>
          <p>
            Got a trail-running desk, a local football column or a deep-dive series the algorithms keep burying? Our
            slotting engine surfaces AdPartner content by sport, region, event or keyword — without re-titling it.
          </p>
        </article>
        <article className="pillar" data-testid="pillar-paas">
          <div className="pillar-num">03</div>
          <h3>Event-driven PaaS (V2 — coming)</h3>
          <p>
            For niche sports and event organisers: pre-event banners, live-stream embeds during competition, post-event
            analytics, exclusive podcast and athlete content. We turn under-viewed events into measurable economic
            engines — built around your IP, not on top of it.
          </p>
        </article>
      </div>

      {!showForm && !submitted && (
        <section className="partners-cta" data-testid="partners-cta">
          <h3>Bring your sport to the front page.</h3>
          <p>Tell us about your publication or event — we'll be in touch within 48 hours.</p>
          <button className="cta-btn" onClick={() => setShowForm(true)} data-testid="open-form-btn">Start an application</button>
          <p className="cta-or">or email <a href="mailto:WSD.AdPartner@worldsportdaily.com" className="adp-email"><strong>WSD</strong><span className="adp-dot">·</span><strong>AdPartner</strong>@worldsportdaily.com</a></p>
        </section>
      )}

      {showForm && !submitted && (
        <form className="adp-form" onSubmit={onSubmit} data-testid="adpartner-form">
          <h3>AdPartner Application</h3>
          <p className="adp-intro">
            We're selective. We onboard partners whose content is original, properly attributed, and whose feeds we can
            surface without modification. Tell us about you.
          </p>
          <div className="adp-grid">
            <label>Publication / organisation *
              <input type="text" value={form.publication} onChange={(e) => setField("publication", e.target.value)} required data-testid="form-publication" />
            </label>
            <label>Your name *
              <input type="text" value={form.contact_name} onChange={(e) => setField("contact_name", e.target.value)} required data-testid="form-contact" />
            </label>
            <label>Email *
              <input type="email" value={form.email} onChange={(e) => setField("email", e.target.value)} required data-testid="form-email" />
            </label>
            <label>Role
              <input type="text" placeholder="Editor, Publisher, Sponsor lead…" value={form.role} onChange={(e) => setField("role", e.target.value)} data-testid="form-role" />
            </label>
            <label>Website
              <input type="url" placeholder="https://…" value={form.website} onChange={(e) => setField("website", e.target.value)} data-testid="form-website" />
            </label>
            <label>RSS feed URL
              <input type="url" placeholder="https://yoursite.com/rss" value={form.rss_url} onChange={(e) => setField("rss_url", e.target.value)} data-testid="form-rss" />
            </label>
          </div>

          <fieldset className="adp-sports">
            <legend>Sports you cover (pick any)</legend>
            <div className="adp-sport-chips">
              {SPORTS.filter((s) => s.id !== "all").map((s) => (
                <button
                  type="button"
                  key={s.id}
                  className={`adp-chip${form.sports.includes(s.label) ? " on" : ""}`}
                  onClick={() => toggleSport(s.label)}
                  data-testid={`form-sport-${s.id}`}
                >{s.label}</button>
              ))}
            </div>
          </fieldset>

          <label>Partnership interest
            <select value={form.partnership_type} onChange={(e) => setField("partnership_type", e.target.value)} data-testid="form-type">
              {ADPARTNER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>

          <label>Anything else we should know?
            <textarea rows="4" value={form.message} onChange={(e) => setField("message", e.target.value)} placeholder="Frequency, audience size, exclusive event you'd want to feature, anything." data-testid="form-message" />
          </label>

          <label className="adp-consent">
            <input type="checkbox" checked={form.consent} onChange={(e) => setField("consent", e.target.checked)} data-testid="form-consent" />
            <span>
              I've read and agree to the WSD <button type="button" className="adp-inline-link" onClick={() => onGoto("privacy")} data-testid="form-link-privacy">Privacy Policy</button> and <button type="button" className="adp-inline-link" onClick={() => onGoto("terms")} data-testid="form-link-terms">Terms of Service</button>, and I confirm I am authorised to share my publication's RSS feed.
            </span>
          </label>

          {error && <div className="adp-error" data-testid="form-error">{error}</div>}

          <div className="adp-actions">
            <button type="button" className="cta-btn ghost" onClick={() => setShowForm(false)} data-testid="form-cancel">Cancel</button>
            <button type="submit" className="cta-btn" disabled={submitting} data-testid="form-submit">
              {submitting ? "Sending…" : "Submit application"}
            </button>
          </div>
        </form>
      )}

      {submitted && (
        <section className="partners-cta" data-testid="partners-success">
          <h3>Got it — thank you.</h3>
          <p>Your application is in. We'll review it and reply from <strong>WSD.AdPartner@worldsportdaily.com</strong> within 48 hours.</p>
          <button className="cta-btn" onClick={onBack} data-testid="success-back">Back to the front page</button>
        </section>
      )}
    </div>
  );
}

/* ─── PRIVACY POLICY ──────────────────────────────────────────────────── */
function PrivacyView({ onBack }) {
  return (
    <div className="partners legal" data-testid="privacy-view">
      <button className="partners-back" onClick={onBack} data-testid="privacy-back-btn">← Back to the front page</button>
      <header className="partners-hero">
        <div className="kicker">Last updated · {new Date().toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</div>
        <h1>Privacy Policy</h1>
        <p>
          World Sports Daily ("WSD", "we") is a sports news aggregator. We surface and lift publisher headlines —
          we never rehost article bodies, never reframe pages in iframes, and never collect data on you while you're
          reading on a publisher's site. This policy explains what we do collect on <em>our</em> site, and why.
        </p>
      </header>

      <article className="legal-body">
        <h2>1. What we collect</h2>
        <p>WSD intentionally collects very little.</p>
        <ul>
          <li><strong>Anonymous click counts.</strong> When you click a headline, we record the article ID and a one-day hashed visitor token (derived from your IP + the current calendar day). We use this to power the "Most Visited 24h" rail and to give AdPartners aggregate, non-identifying interest signals. The token cannot be reversed into your IP and is discarded after the 24-hour window.</li>
          <li><strong>AdPartner applications.</strong> If you submit our AdPartner form, we store the details you give us (publication, name, email, RSS URL, sports covered, your message) along with the submission timestamp and your IP at the time of submission, solely to respond to your application.</li>
          <li><strong>Standard server logs.</strong> Like every website, our servers automatically log IP addresses, user-agent strings and timestamps for security and abuse-prevention. These are rotated regularly.</li>
        </ul>

        <h2>2. What we don't collect</h2>
        <ul>
          <li>We do not require accounts; there is no signup, no login, no personal profile.</li>
          <li>We do not track your reading on publisher sites — once you click a headline, you leave WSD entirely, in a new browser tab, on the publisher's domain.</li>
          <li>We do not reproduce article bodies, paywalled content, or images we are not licensed to display. We surface what publishers explicitly make available via their RSS feeds (title + image + link).</li>
        </ul>

        <h2>3. Cookies & similar technologies</h2>
        <p>
          WSD itself uses no first-party tracking cookies. When we display advertising via Google Ads or Microsoft
          Advertising (when these are wired up), those networks may set their own cookies for ad personalisation and
          measurement, governed by their own privacy policies (see
          <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer"> Google's policy</a>
          and <a href="https://privacy.microsoft.com/privacystatement" target="_blank" rel="noopener noreferrer">Microsoft's statement</a>).
          We will display a clear cookie-consent banner before any third-party ad cookies are set in jurisdictions that require it (EU/UK/EEA, California, and similar).
        </p>

        <h2>4. Third parties we work with</h2>
        <ul>
          <li><strong>Publishers</strong> — we surface their feeds with attribution and link back; no reframing.</li>
          <li><strong>Ad networks (Google, Microsoft)</strong> — when enabled, they serve ads in our 728×90 / 300×250 / 970×250 slots.</li>
          <li><strong>Score providers</strong> — TheSportsDB powers the live-score ticker; we send no personal data to them.</li>
          <li><strong>Hosting</strong> — the site runs on Emergent's managed cloud infrastructure.</li>
        </ul>

        <h2>5. Your rights</h2>
        <p>
          If you've submitted an AdPartner application, you may request a copy or deletion of your record at any time by
          emailing <a href="mailto:WSD.AdPartner@worldsportdaily.com">WSD.AdPartner@worldsportdaily.com</a>. We'll
          confirm and act within 30 days.
        </p>
        <p>
          Residents of the EU/UK/EEA (GDPR) and California (CCPA) have additional statutory rights of access, correction,
          deletion, portability, and opt-out of "sale" of personal information. WSD does not sell personal information.
        </p>

        <h2>6. Children</h2>
        <p>WSD is not directed to children under 13. We do not knowingly collect personal information from anyone under 13.</p>

        <h2>7. Changes</h2>
        <p>If we change this policy materially, we'll bump the "Last updated" date at the top and surface a notice on the front page for at least 30 days.</p>

        <h2>8. Contact</h2>
        <p>Privacy questions: <a href="mailto:WSD.AdPartner@worldsportdaily.com">WSD.AdPartner@worldsportdaily.com</a></p>
      </article>
    </div>
  );
}

/* ─── TERMS OF SERVICE ────────────────────────────────────────────────── */
function TermsView({ onBack }) {
  return (
    <div className="partners legal" data-testid="terms-view">
      <button className="partners-back" onClick={onBack} data-testid="terms-back-btn">← Back to the front page</button>
      <header className="partners-hero">
        <div className="kicker">Last updated · {new Date().toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</div>
        <h1>Terms of Service</h1>
        <p>
          Plain-English terms. By using World Sports Daily ("WSD") you agree to the points below.
        </p>
      </header>

      <article className="legal-body">
        <h2>1. What WSD is</h2>
        <p>
          WSD is a free, public, read-only <em>aggregator</em> of sports headlines. We display titles, source attribution,
          a thumbnail image and a link sourced from publishers' own RSS feeds. WSD is the menu — the publishers are the
          kitchen.
        </p>

        <h2>2. How we treat publishers and authors</h2>
        <ul>
          <li>We <strong>never</strong> reproduce article bodies. We surface the title and the link only.</li>
          <li>We <strong>never</strong> reframe a publisher's page inside WSD. Every click opens the publisher's own page in a new browser tab.</li>
          <li>We do not strip, hide or replace publisher advertising, paywalls, or subscription gates.</li>
          <li>We do not rewrite headlines for clicks. We display them as the publisher wrote them.</li>
          <li>We honour robots.txt, RSS terms-of-use, and any explicit takedown request. Publishers can email <a href="mailto:WSD.AdPartner@worldsportdaily.com">WSD.AdPartner@worldsportdaily.com</a> to be removed from our feed list within 48 hours.</li>
        </ul>

        <h2>3. Intellectual property</h2>
        <p>
          Headlines, article content, images and trademarks remain the property of the original publishers and rights
          holders. WSD claims no ownership over publisher content. The WSD name, logo, code and editorial selection of
          which feeds to include are © World Sports Daily.
        </p>

        <h2>4. Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>Scrape, mirror, or systematically download WSD or our underlying API beyond reasonable human use.</li>
          <li>Use WSD to bypass any publisher's paywall, subscription or geographic restriction.</li>
          <li>Interfere with the service, attempt unauthorized access, or submit fraudulent AdPartner applications.</li>
        </ul>

        <h2>5. No editorial endorsement</h2>
        <p>
          Inclusion of a headline on WSD is not an endorsement of its content, accuracy, or the publisher's views.
          Readers should rely on the original publisher for the full story and corrections.
        </p>

        <h2>6. AdPartner applications</h2>
        <p>
          Submitting an AdPartner application does not create a contract. We respond to all applications, but acceptance
          is at WSD's editorial discretion. If accepted, a separate AdPartner Agreement will govern the relationship.
        </p>

        <h2>7. No warranty</h2>
        <p>
          WSD is provided "as is". We do our best to keep the feed fresh and the links accurate, but we make no warranty
          that the service will be uninterrupted, error-free, or that any specific headline will be available at any given
          moment. Live scores are sourced from third parties and may lag or be unavailable.
        </p>

        <h2>8. Limitation of liability</h2>
        <p>
          To the maximum extent permitted by law, WSD is not liable for any indirect, incidental, special or consequential
          damages arising from your use of the site, links to third-party publishers, or third-party advertising.
        </p>

        <h2>9. Changes</h2>
        <p>We may update these terms. Material changes get a 30-day notice on the front page and a new "Last updated" date.</p>

        <h2>10. Contact</h2>
        <p>Legal & takedown: <a href="mailto:WSD.AdPartner@worldsportdaily.com">WSD.AdPartner@worldsportdaily.com</a></p>
      </article>
    </div>
  );
}

/* ─── SEARCH BAR ───────────────────────────────────────────────────────── */
function SearchBar({ query, onChange, onSubmit, onClear }) {
  return (
    <form
      className="searchbar"
      data-testid="searchbar"
      onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
      role="search"
    >
      <span className="searchbar-icon" aria-hidden="true">⌕</span>
      <input
        type="search"
        className="searchbar-input"
        data-testid="search-input"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search 26 sports — players, teams, leagues, events…"
        aria-label="Search headlines"
        autoComplete="off"
      />
      {query && (
        <button
          type="button"
          className="searchbar-clear"
          onClick={onClear}
          aria-label="Clear search"
          data-testid="search-clear"
        >✕</button>
      )}
      <button type="submit" className="searchbar-submit" data-testid="search-submit">Search</button>
    </form>
  );
}

/* ─── COOKIE / CONSENT BANNER (GDPR + CCPA basic) ─────────────────────── */
function CookieBanner({ onAccept, onReject, onPrivacy }) {
  return (
    <div className="cookie-banner" role="dialog" aria-live="polite" data-testid="cookie-banner">
      <div className="cookie-banner-body">
        <strong>We respect your reading.</strong>{" "}
        WSD itself uses no tracking cookies. When ads are enabled, our partners (Google, Microsoft)
        may set cookies for personalisation & measurement. You control them here. See our{" "}
        <button type="button" className="cookie-link" onClick={onPrivacy} data-testid="cookie-privacy-link">Privacy Policy</button>.
      </div>
      <div className="cookie-banner-actions">
        <button
          type="button"
          className="cookie-btn cookie-btn-reject"
          onClick={onReject}
          data-testid="cookie-reject"
        >Reject non-essential</button>
        <button
          type="button"
          className="cookie-btn cookie-btn-accept"
          onClick={onAccept}
          data-testid="cookie-accept"
        >Accept all</button>
      </div>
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
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [cookieConsent, setCookieConsent] = useState(() => {
    try { return localStorage.getItem("wsd_cookie_consent"); } catch { return null; }
  });
  const [featuredEvents, setFeaturedEvents] = useState([]);
  const [trending, setTrending] = useState([]);
  const [edition, setEdition] = useState({ issue_number: 1 });

  const sport = useMemo(() => SPORTS.find((s) => s.id === activeSport) || SPORTS[0], [activeSport]);

  const loadFrontPage = useCallback(async () => {
    try {
      const r = await axios.get(`${API}/news`, { params: { limit: 30 } });
      // Empty result from a transient hiccup? Keep what we already have on screen.
      if (r.data && r.data.length > 0) setFrontPage(r.data);
    } catch { /* keep previous */ }
  }, []);

  const loadFeed = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = { limit: 60 };
      if (sport.cat) params.category = sport.cat;
      // Variant takes priority when present; otherwise use the sport's keyword.
      // When sport.cat AND a variant are set (e.g. Cricket + T20), we keep the
      // category filter so we don't leak unrelated headlines into the feed.
      if (searchQuery) params.q = searchQuery;
      else if (variant) params.q = variant;
      else if (sport.q) params.q = sport.q;
      // When searching, drop the category filter so we span all sports.
      if (searchQuery) delete params.category;
      const r = await axios.get(`${API}/news`, { params });
      // Only swap to fewer articles on an EXPLICIT navigation (silent=false).
      // Silent background refreshes never blank the page when feeds are quiet.
      if (r.data && r.data.length > 0) setArticles(r.data);
      else if (!silent) setArticles([]);
    } catch {
      if (!silent) setArticles([]);
    }
    finally { if (!silent) setLoading(false); }
  }, [sport, variant, searchQuery]);

  const loadScores = useCallback(async () => {
    try { const r = await axios.get(`${API}/scores/live`); setScores(r.data || []); } catch { /* noop */ }
  }, []);

  const loadFeaturedEvents = useCallback(async (cat) => {
    try {
      const params = cat && cat !== "all" ? { category: cat } : {};
      const r = await axios.get(`${API}/featured-events`, { params });
      setFeaturedEvents(r.data || []);
    } catch { setFeaturedEvents([]); }
  }, []);

  const loadTrending = useCallback(async (cat) => {
    try {
      const params = { limit: 3 };
      if (cat && cat !== "all") params.category = cat;
      const r = await axios.get(`${API}/news/most-visited`, { params });
      setTrending(r.data || []);
    } catch { setTrending([]); }
  }, []);

  useEffect(() => { loadFeed(); }, [loadFeed]);
  useEffect(() => { loadFrontPage(); }, [loadFrontPage]);
  useEffect(() => { loadScores(); const id = setInterval(loadScores, 60_000); return () => clearInterval(id); }, [loadScores]);
  useEffect(() => { loadFeaturedEvents(sport.cat); }, [loadFeaturedEvents, sport.cat]);
  useEffect(() => { loadTrending(sport.cat); }, [loadTrending, sport.cat]);
  useEffect(() => {
    axios.get(`${API}/edition`).then((r) => setEdition(r.data || { issue_number: 1 })).catch(() => {});
  }, []);

  const editionLine = useMemo(() => {
    const today = new Date();
    const dateStr = today.toLocaleDateString(undefined, {
      weekday: "long", month: "long", day: "numeric", year: "numeric",
    });
    const issueStr = String(edition.issue_number || 1).padStart(3, "0");
    return `${dateStr} Edition: Issue ${issueStr}`;
  }, [edition.issue_number]);

  const registerClick = async (a) => { try { await axios.post(`${API}/news/click`, { article_id: a.id }); } catch { /* noop */ } };
  const openArticle = (a) => { registerClick(a); window.open(a.url, "_blank", "noopener,noreferrer"); };
  const refresh = async () => {
    setRefreshing(true);
    try {
      await axios.post(`${API}/news/refresh`);
      // Silent reloads — keep existing content visible while new headlines load in.
      await Promise.all([loadFeed(true), loadFrontPage()]);
    } finally { setRefreshing(false); }
  };

  const pickSport = (id) => { setActiveSport(id); setVariant(null); setSearchQuery(""); setSearchInput(""); setView("home"); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const pickVariant = (sportId, v) => { setActiveSport(sportId); setVariant(v); setSearchQuery(""); setSearchInput(""); setView("home"); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const submitSearch = () => {
    const q = searchInput.trim();
    setSearchQuery(q);
    setVariant(null);
    setView("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const clearSearch = () => { setSearchInput(""); setSearchQuery(""); };

  const acceptCookies = () => {
    try { localStorage.setItem("wsd_cookie_consent", "accepted"); } catch { /* noop */ }
    setCookieConsent("accepted");
  };
  const rejectCookies = () => {
    try { localStorage.setItem("wsd_cookie_consent", "rejected"); } catch { /* noop */ }
    setCookieConsent("rejected");
  };

  const columns = useMemo(() => {
    const cols = [[], [], []];
    articles.forEach((a, i) => cols[i % 3].push(a));
    return cols;
  }, [articles]);

  const breaking = useMemo(() => frontPage.slice(0, 10), [frontPage]); // eslint-disable-line no-unused-vars
  const featured = useMemo(() => frontPage.slice(0, 2), [frontPage]); // eslint-disable-line no-unused-vars

  const pageTitle = searchQuery
    ? `Search · "${searchQuery}"`
    : activeSport === "all"
      ? "Top Sports News around the World"
      : `${sport.label} News around the World`;

  return (
    <div className="App">
      <div className="wsd-page">
        <header className="masthead masthead-banner-v2" data-testid="masthead">
          <div className="masthead-toprow">
            <div className="edition" data-testid="edition">{editionLine}</div>
            <div className="masthead-search-wrap">
              <SearchBar
                query={searchInput}
                onChange={setSearchInput}
                onSubmit={submitSearch}
                onClear={clearSearch}
              />
            </div>
          </div>
          <div
            className="masthead-banner"
            onClick={() => { setView("home"); pickSport("all"); }}
            style={{ cursor: "pointer" }}
            data-testid="masthead-banner"
          >
            <img
              src="/assets/wsd-banner.png"
              alt="World Sports Daily"
              className="masthead-banner-img"
            />
          </div>
          <div className="tagline tagline-centered">
            The front page of global sports. Headlines from the publishers that cover the game — delivered straight, no clickbait rewrites.
          </div>
        </header>

        {/* LIVE TICKER — full-bleed, sits immediately under the masthead's
            double-blue rule. Always present, regardless of active sport. */}
        <div className="top-strip-fullbleed" data-testid="top-strip-ticker">
          <LiveTicker scores={scores} />
        </div>

        {/* LEADERBOARD ad — full available width, right under the ticker. */}
        <div className="below-banner-ad" data-testid="below-banner-ad">
          <AdSlot size="leaderboard" network="google" />
        </div>

        {view === "editor-login" ? (
          <EditorLoginView
            onBack={() => setView("home")}
            onSignedIn={() => setView("editor-center")}
          />
        ) : view === "editor-center" ? (
          getEditorToken() ? (
            <CommandCenterView
              username="EditorWSDAllaccess"
              onBack={() => setView("home")}
              onLogout={() => { sessionStorage.removeItem("wsd_editor_token"); setView("home"); }}
              onOpen={(id) => setView(`editor-${id}`)}
            />
          ) : (
            <EditorLoginView onBack={() => setView("home")} onSignedIn={() => setView("editor-center")} />
          )
        ) : view === "editor-sources" ? (
          getEditorToken() ? (
            <SourcesDashboardView
              username="EditorWSDAllaccess"
              categories={SPORTS.filter((s) => s.cat).map((s) => s.cat)}
              onBack={() => setView("editor-center")}
              onLogout={() => { sessionStorage.removeItem("wsd_editor_token"); setView("home"); }}
            />
          ) : (
            <EditorLoginView onBack={() => setView("home")} onSignedIn={() => setView("editor-sources")} />
          )
        ) : view === "adpartner" ? (
          <AdPartnerView onBack={() => setView("home")} onGoto={(v) => setView(v)} />
        ) : view === "privacy" ? (
          <PrivacyView onBack={() => setView("home")} />
        ) : view === "terms" ? (
          <TermsView onBack={() => setView("home")} />
        ) : (
          <div className="content-with-rails" data-testid="content-with-rails">
            <aside className="content-rail content-rail-left" data-testid="content-rail-left">
              <div className="rail-ad"><AdSlot size="rectangle" network="google" /></div>
              <div className="rail-ad"><AdSlot size="rectangle" network="microsoft" /></div>
              <div className="rail-ad"><AdSlot size="halfpage" network="google" /></div>
            </aside>
            <main className="content-main">
            {activeSport === "all" && (
              <>
                <BriefStrip articles={frontPage} onOpenArticle={openArticle} />
                {!loading && <TopGlobeSection articles={frontPage} onOpen={openArticle} />}
                <div className="d-topbanner-wrap"><AdSlot size="leaderboard" network="google" /></div>
              </>
            )}

            <SportsReel activeSport={activeSport} onPickSport={pickSport} onPickVariant={pickVariant} />

            {activeSport === "marathon" && <MarathonsPanel />}
            <FeaturedEventsPanel events={featuredEvents} />

            {activeSport !== "all" && !searchQuery && (
              <TrendingStrip
                articles={trending}
                sportLabel={sport.label}
                onOpen={openArticle}
              />
            )}

            <section className="d-streamhead" data-testid="streamhead">
              <h2>{pageTitle}</h2>
              <div className="d-streamhead-right">
                {searchQuery && (
                  <span className="variant-chip" data-testid="search-chip">
                    Search · {searchQuery}
                    <button onClick={clearSearch} aria-label="Clear search" data-testid="search-chip-clear">✕</button>
                  </span>
                )}
                {variant && (
                  <span className="variant-chip" data-testid="variant-chip">
                    {variant}
                    <button onClick={() => setVariant(null)} aria-label="Clear variant" data-testid="variant-clear">✕</button>
                  </span>
                )}
                <span className="d-streamhead-accent">Updated every 12 hours · open in source</span>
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
                {searchQuery
                  ? `No headlines match "${searchQuery}". Try a different keyword.`
                  : `No headlines yet for ${sport.label}${variant ? ` · ${variant}` : ""}. Try Pull Latest or pick another sport.`}
              </div>
            ) : (
              <div className="h-layout" data-testid="story-grid">
                <NewsColumn articles={columns[0]} columnIndex={0} onOpen={openArticle} header="Headlines" />
                <NewsColumn articles={columns[1]} columnIndex={1} onOpen={openArticle} header="More from the wire" />
                <NewsColumn articles={columns[2]} columnIndex={2} onOpen={openArticle} header="Also worth a read" />
              </div>
            )}

            <div className="d-bottombanner-wrap"><AdSlot size="billboard" network="microsoft" /></div>
            </main>
            <aside className="content-rail content-rail-right" data-testid="content-rail-right">
              <div className="rail-ad"><AdSlot size="rectangle" network="microsoft" /></div>
              <div className="rail-ad"><AdSlot size="rectangle" network="google" /></div>
              <div className="rail-ad"><AdSlot size="halfpage" network="microsoft" /></div>
            </aside>
          </div>
        )}

        <footer className="foot" data-testid="footer">
          <div className="foot-left">
            <div>© World Sports Daily — We surface and lift publisher headlines. Every click opens the source publication, full page, as published.</div>
            <div className="foot-legal">
              <button className="foot-link" onClick={() => setView("privacy")} data-testid="footer-privacy">Privacy Policy</button>
              <span aria-hidden="true">·</span>
              <button className="foot-link" onClick={() => setView("terms")} data-testid="footer-terms">Terms of Service</button>
              <span aria-hidden="true">·</span>
              <button className="foot-link" onClick={() => setView("adpartner")} data-testid="footer-adpartner">AdPartners</button>
              <span aria-hidden="true">·</span>
              <button
                className="foot-link foot-link-staff"
                onClick={() => setView(getEditorToken() ? "editor-center" : "editor-login")}
                data-testid="footer-editorial-staff"
                title="Editorial staff only"
              >Editorial Staff</button>
            </div>
          </div>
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
      {!cookieConsent && (
        <CookieBanner
          onAccept={acceptCookies}
          onReject={rejectCookies}
          onPrivacy={() => setView("privacy")}
        />
      )}
    </div>
  );
}

export default App;
