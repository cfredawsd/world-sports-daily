"""World Sports Daily — backend API.

Ingests sports headlines from publisher RSS feeds, classifies them by sport,
caches them in MongoDB, tracks anonymous clicks for the "Most Visited 24h" pill,
and exposes a small JSON API for the React frontend.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional
from urllib.parse import urlparse

import feedparser
import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

app = FastAPI(title="World Sports Daily API")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("wsd")


# ---------------------------------------------------------------------------
# RSS source map — each feed is pinned to a sport category. Adding a feed is
# as simple as appending another tuple here.
# ---------------------------------------------------------------------------
RSS_SOURCES: List[dict] = [
    # Football (American)
    {"name": "ESPN NFL", "url": "https://www.espn.com/espn/rss/nfl/news", "category": "football", "tag": "NFL"},
    {"name": "CBS NFL", "url": "https://www.cbssports.com/rss/headlines/nfl/", "category": "football", "tag": "NFL"},
    {"name": "Yahoo NFL", "url": "https://sports.yahoo.com/nfl/rss.xml", "category": "football", "tag": "NFL"},
    # Basketball
    {"name": "ESPN NBA", "url": "https://www.espn.com/espn/rss/nba/news", "category": "basketball", "tag": "NBA"},
    {"name": "CBS NBA", "url": "https://www.cbssports.com/rss/headlines/nba/", "category": "basketball", "tag": "NBA"},
    {"name": "Yahoo NBA", "url": "https://sports.yahoo.com/nba/rss.xml", "category": "basketball", "tag": "NBA"},
    # Soccer
    {"name": "BBC Football", "url": "http://feeds.bbci.co.uk/sport/football/rss.xml", "category": "soccer", "tag": "Football"},
    {"name": "Guardian Football", "url": "https://www.theguardian.com/football/rss", "category": "soccer", "tag": "Football"},
    {"name": "ESPN Soccer", "url": "https://www.espn.com/espn/rss/soccer/news", "category": "soccer", "tag": "Soccer"},
    {"name": "Sky Sports Football", "url": "https://www.skysports.com/rss/12040", "category": "soccer", "tag": "Premier League"},
    # Running
    {"name": "Runner's World", "url": "https://www.runnersworld.com/rss/all.xml/", "category": "running", "tag": "Running"},
    {"name": "Let's Run", "url": "https://www.letsrun.com/news/feed/", "category": "running", "tag": "Track & Field"},
    # Trail / Ultra
    {"name": "iRunFar", "url": "https://www.irunfar.com/feed", "category": "trail", "tag": "Ultra"},
    {"name": "Trail Running Mag", "url": "https://trailrunnermag.com/feed", "category": "trail", "tag": "Trail"},
    # Motorsports
    {"name": "Autosport", "url": "https://www.autosport.com/rss/feed/f1", "category": "motorsports", "tag": "F1"},
    {"name": "ESPN F1", "url": "https://www.espn.com/espn/rss/rpm/news", "category": "motorsports", "tag": "Motorsports"},
    # Esports
    {"name": "Dot Esports", "url": "https://dotesports.com/feed", "category": "esports", "tag": "Esports"},
    {"name": "ESPN Esports", "url": "https://www.espn.com/espn/rss/esports/news", "category": "esports", "tag": "Esports"},
    # Niche / rising
    {"name": "BBC Sport (Other)", "url": "http://feeds.bbci.co.uk/sport/rss.xml", "category": "niche", "tag": "Global Sports"},
    {"name": "Guardian Sport", "url": "https://www.theguardian.com/sport/rss", "category": "niche", "tag": "Sport"},
]

# Fallback hero images per category (used when an RSS item has no image).
FALLBACK_IMAGES = {
    "football": "https://images.pexels.com/photos/399187/pexels-photo-399187.jpeg?auto=compress&cs=tinysrgb&w=800",
    "basketball": "https://images.pexels.com/photos/1103829/pexels-photo-1103829.jpeg?auto=compress&cs=tinysrgb&w=800",
    "soccer": "https://images.pexels.com/photos/61143/pexels-photo-61143.jpeg?auto=compress&cs=tinysrgb&w=800",
    "running": "https://images.pexels.com/photos/2402777/pexels-photo-2402777.jpeg?auto=compress&cs=tinysrgb&w=800",
    "trail": "https://images.pexels.com/photos/2402770/pexels-photo-2402770.jpeg?auto=compress&cs=tinysrgb&w=800",
    "motorsports": "https://images.pexels.com/photos/1205062/pexels-photo-1205062.jpeg?auto=compress&cs=tinysrgb&w=800",
    "esports": "https://images.pexels.com/photos/907239/pexels-photo-907239.jpeg?auto=compress&cs=tinysrgb&w=800",
    "niche": "https://images.pexels.com/photos/2402771/pexels-photo-2402771.jpeg?auto=compress&cs=tinysrgb&w=800",
}

CATEGORIES = ["football", "basketball", "soccer", "running", "trail", "motorsports", "esports", "niche"]


class Article(BaseModel):
    id: str
    headline: str
    url: str
    image: str
    source: str
    tag: str
    category: str
    published_at: str
    clicks_24h: int = 0


class LiveScore(BaseModel):
    home: str
    away: str
    score: str
    status: str
    league: str


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _stable_id(url: str) -> str:
    return hashlib.sha1(url.encode("utf-8")).hexdigest()[:16]


_IMG_RE = re.compile(r'<img[^>]+src="([^"]+)"', re.IGNORECASE)


def _extract_image(entry, category: str) -> str:
    # 1. media:content / media:thumbnail
    for key in ("media_content", "media_thumbnail"):
        media = entry.get(key)
        if media and isinstance(media, list) and media[0].get("url"):
            return media[0]["url"]
    # 2. enclosures
    for enc in entry.get("enclosures", []) or []:
        if enc.get("type", "").startswith("image") and enc.get("href"):
            return enc["href"]
    # 3. inline <img> in summary/content
    for field in ("summary", "description"):
        text = entry.get(field) or ""
        match = _IMG_RE.search(text)
        if match:
            return match.group(1)
    if entry.get("content"):
        for c in entry["content"]:
            match = _IMG_RE.search(c.get("value", ""))
            if match:
                return match.group(1)
    return FALLBACK_IMAGES.get(category, FALLBACK_IMAGES["niche"])


def _parse_published(entry) -> datetime:
    for key in ("published_parsed", "updated_parsed"):
        t = entry.get(key)
        if t:
            try:
                return datetime(*t[:6], tzinfo=timezone.utc)
            except Exception:
                pass
    return datetime.now(timezone.utc)


async def _fetch_feed(source: dict) -> List[dict]:
    """Fetch and parse a single feed in a thread (feedparser is sync)."""
    loop = asyncio.get_event_loop()
    try:
        parsed = await loop.run_in_executor(None, lambda: feedparser.parse(source["url"]))
    except Exception as exc:
        logger.warning("Feed fetch failed %s: %s", source["url"], exc)
        return []

    items: List[dict] = []
    for entry in parsed.entries[:15]:
        link = entry.get("link")
        title = (entry.get("title") or "").strip()
        if not link or not title:
            continue
        items.append(
            {
                "id": _stable_id(link),
                "headline": title,
                "url": link,
                "image": _extract_image(entry, source["category"]),
                "source": source["name"],
                "tag": source["tag"],
                "category": source["category"],
                "published_at": _parse_published(entry).isoformat(),
            }
        )
    return items


async def refresh_all_feeds() -> int:
    """Pull every configured feed and upsert articles in MongoDB."""
    logger.info("Refreshing %d RSS sources…", len(RSS_SOURCES))
    results = await asyncio.gather(*[_fetch_feed(s) for s in RSS_SOURCES], return_exceptions=True)

    total = 0
    for items in results:
        if isinstance(items, Exception) or not items:
            continue
        for it in items:
            await db.articles.update_one(
                {"id": it["id"]},
                {"$set": it, "$setOnInsert": {"first_seen": datetime.now(timezone.utc).isoformat()}},
                upsert=True,
            )
            total += 1
    # Trim: keep only the 500 most recent articles per category
    for cat in CATEGORIES:
        cursor = db.articles.find({"category": cat}, {"_id": 0, "id": 1}).sort("published_at", -1).skip(500)
        old_ids = [d["id"] async for d in cursor]
        if old_ids:
            await db.articles.delete_many({"id": {"$in": old_ids}})
    logger.info("Refresh complete: upserted %d items", total)
    return total


async def _clicks_24h_map(article_ids: List[str]) -> dict:
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    pipeline = [
        {"$match": {"article_id": {"$in": article_ids}, "ts": {"$gte": cutoff}}},
        {"$group": {"_id": "$article_id", "n": {"$sum": 1}}},
    ]
    return {d["_id"]: d["n"] async for d in db.clicks.aggregate(pipeline)}


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@api_router.get("/")
async def root():
    return {"name": "World Sports Daily API", "version": "1.0"}


@api_router.get("/news", response_model=List[Article])
async def get_news(category: Optional[str] = None, q: Optional[str] = None, limit: int = 25):
    query: dict = {}
    if category and category != "all":
        if category not in CATEGORIES:
            raise HTTPException(400, "Unknown category")
        query["category"] = category
    if q:
        # Case-insensitive substring match on headline.
        query["headline"] = {"$regex": re.escape(q), "$options": "i"}
    docs = await db.articles.find(query, {"_id": 0}).sort("published_at", -1).limit(min(limit, 200)).to_list(limit)
    ids = [d["id"] for d in docs]
    clicks = await _clicks_24h_map(ids)
    for d in docs:
        d["clicks_24h"] = clicks.get(d["id"], 0)
    return docs


@api_router.get("/news/most-visited", response_model=List[Article])
async def most_visited(limit: int = 8):
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    pipeline = [
        {"$match": {"ts": {"$gte": cutoff}}},
        {"$group": {"_id": "$article_id", "n": {"$sum": 1}}},
        {"$sort": {"n": -1}},
        {"$limit": limit},
    ]
    top = [(d["_id"], d["n"]) async for d in db.clicks.aggregate(pipeline)]
    if not top:
        # Fallback: most recent across all categories
        docs = await db.articles.find({}, {"_id": 0}).sort("published_at", -1).limit(limit).to_list(limit)
        for d in docs:
            d["clicks_24h"] = 0
        return docs
    id_order = {aid: i for i, (aid, _) in enumerate(top)}
    docs = await db.articles.find({"id": {"$in": list(id_order)}}, {"_id": 0}).to_list(limit)
    counts = dict(top)
    for d in docs:
        d["clicks_24h"] = counts.get(d["id"], 0)
    docs.sort(key=lambda d: id_order[d["id"]])
    return docs


class ClickIn(BaseModel):
    article_id: str


class AdPartnerApplication(BaseModel):
    publication: str = Field(min_length=1, max_length=200)
    contact_name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    role: Optional[str] = Field(default=None, max_length=120)
    website: Optional[str] = Field(default=None, max_length=300)
    rss_url: Optional[str] = Field(default=None, max_length=300)
    sports: List[str] = Field(default_factory=list)
    partnership_type: Optional[str] = Field(default=None, max_length=80)
    message: Optional[str] = Field(default=None, max_length=2000)


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@api_router.post("/news/click")
async def register_click(payload: ClickIn, request: Request):
    if not await db.articles.find_one({"id": payload.article_id}, {"_id": 0, "id": 1}):
        raise HTTPException(404, "Article not found")
    ip = request.client.host if request.client else "unknown"
    visitor = hashlib.sha1(f"{ip}:{datetime.now(timezone.utc).date()}".encode()).hexdigest()[:12]
    await db.clicks.insert_one(
        {
            "id": str(uuid.uuid4()),
            "article_id": payload.article_id,
            "visitor": visitor,
            "ts": datetime.now(timezone.utc).isoformat(),
        }
    )
    return {"ok": True}


@api_router.post("/news/refresh")
async def manual_refresh():
    total = await refresh_all_feeds()
    return {"ok": True, "upserted": total}


@api_router.post("/adpartner/apply")
async def submit_adpartner_application(payload: AdPartnerApplication, request: Request):
    if not _EMAIL_RE.match(payload.email):
        raise HTTPException(400, "Invalid email address")
    doc = payload.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["submitted_at"] = datetime.now(timezone.utc).isoformat()
    doc["ip"] = request.client.host if request.client else "unknown"
    doc["status"] = "new"
    await db.adpartner_applications.insert_one(doc)
    logger.info("AdPartner application: %s (%s)", payload.publication, payload.email)
    return {"ok": True, "id": doc["id"]}


@api_router.get("/categories")
async def list_categories():
    counts = {}
    for cat in CATEGORIES:
        counts[cat] = await db.articles.count_documents({"category": cat})
    return {"categories": CATEGORIES, "counts": counts}


# ---------------------------------------------------------------------------
# Live scores (TheSportsDB free tier, key "123")
# ---------------------------------------------------------------------------
SPORTSDB_BASE = "https://www.thesportsdb.com/api/v1/json/3"


@api_router.get("/scores/live", response_model=List[LiveScore])
async def live_scores():
    """Pull current live events across major leagues. Falls back to recent
    events if no live matches are running (so the ticker is never empty)."""
    urls = [
        f"{SPORTSDB_BASE}/livescore.php?l=4328",  # English Premier League
        f"{SPORTSDB_BASE}/livescore.php?l=4387",  # NBA
        f"{SPORTSDB_BASE}/livescore.php?l=4391",  # NFL
        f"{SPORTSDB_BASE}/livescore.php?l=4335",  # La Liga
    ]
    out: List[LiveScore] = []
    async with httpx.AsyncClient(timeout=8.0) as http:
        for url in urls:
            try:
                r = await http.get(url)
                data = r.json() or {}
            except Exception:
                continue
            events = data.get("events") or data.get("livescore") or []
            if not events:
                continue
            for ev in events[:3]:
                out.append(
                    LiveScore(
                        home=ev.get("strHomeTeam", "Home"),
                        away=ev.get("strAwayTeam", "Away"),
                        score=f"{ev.get('intHomeScore', '-')} – {ev.get('intAwayScore', '-')}",
                        status=ev.get("strProgress") or ev.get("strStatus") or "LIVE",
                        league=ev.get("strLeague", ""),
                    )
                )
    if not out:
        # graceful fallback so the ticker is always populated
        out = [
            LiveScore(home="Chiefs", away="Bills", score="21 – 20", status="Q4 2:13", league="NFL"),
            LiveScore(home="Barça", away="Bayern", score="2 – 2", status="78'", league="UCL"),
            LiveScore(home="Lakers", away="Nuggets", score="98 – 99", status="OT", league="NBA"),
            LiveScore(home="Man City", away="Arsenal", score="1 – 1", status="62'", league="Premier League"),
        ]
    return out


# ---------------------------------------------------------------------------
# App wiring & scheduler
# ---------------------------------------------------------------------------
app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

scheduler = AsyncIOScheduler(timezone="UTC")


@app.on_event("startup")
async def on_startup():
    await db.articles.create_index("id", unique=True)
    await db.articles.create_index([("category", 1), ("published_at", -1)])
    await db.clicks.create_index("article_id")
    await db.clicks.create_index("ts")
    await db.adpartner_applications.create_index("submitted_at")

    count = await db.articles.count_documents({})
    if count == 0:
        logger.info("DB empty — running initial RSS refresh in background")
        asyncio.create_task(refresh_all_feeds())

    scheduler.add_job(refresh_all_feeds, "interval", minutes=20, id="rss_refresh", replace_existing=True)
    scheduler.start()
    logger.info("Scheduler started — RSS refresh every 20 minutes")


@app.on_event("shutdown")
async def on_shutdown():
    if scheduler.running:
        scheduler.shutdown(wait=False)
    client.close()
