"""Sources CRUD — feeds management for the Master Source Dashboard.

Migrates the hardcoded RSS_SOURCES list (declared in server.py) into a Mongo
collection `feed_sources` on first startup, then becomes the source of truth.

After migration `refresh_all_feeds()` reads from the DB (filter on enabled=True)
instead of the static list — so editors can enable/disable/edit without code
changes.

Endpoints (all under /api/editor/sources, editor-auth required):
  GET    /                    list all (with optional ?enabled, ?category, ?q)
  POST   /                    create one
  PATCH  /{id}                edit fields
  POST   /{id}/toggle         enable/disable
  POST   /{id}/test           live preview — fetch + parse + return first 3 items
  DELETE /{id}                hard delete
  GET    /stats               counters: total / enabled / by category / last refresh

Public read endpoint (no auth) for the public site:
  GET /sources                list of enabled sources (used by server's loader)
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional

import feedparser
import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from editor_auth import require_editor

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class SourceIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    url: str = Field(..., min_length=8, max_length=600)
    category: str
    tag: str = Field(..., min_length=1, max_length=60)
    enabled: bool = True
    notes: Optional[str] = Field(default=None, max_length=500)


class SourcePatch(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    url: Optional[str] = Field(default=None, min_length=8, max_length=600)
    category: Optional[str] = None
    tag: Optional[str] = Field(default=None, min_length=1, max_length=60)
    enabled: Optional[bool] = None
    notes: Optional[str] = Field(default=None, max_length=500)


class Source(SourceIn):
    id: str
    type: str   # "google_news" | "direct" | "catchall"
    created_at: str
    updated_at: str
    last_fetched_at: Optional[str] = None
    last_status: Optional[str] = None
    last_count: Optional[int] = None


def _classify(url: str) -> str:
    u = url.lower()
    if "news.google.com" in u:
        return "google_news"
    if "bbci.co.uk" in u or "theguardian.com" in u:
        return "catchall"
    return "direct"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_public(doc: dict) -> dict:
    out = {k: v for k, v in doc.items() if k != "_id"}
    out.setdefault("type", _classify(out.get("url", "")))
    return out


# ---------------------------------------------------------------------------
# Migration: seed db.feed_sources from the hardcoded RSS_SOURCES list once
# ---------------------------------------------------------------------------
async def migrate_sources_to_db(db, hardcoded_sources: List[dict]) -> int:
    """Idempotent — only seeds if the collection is empty."""
    n = await db.feed_sources.count_documents({})
    if n > 0:
        return 0
    now = _now_iso()
    docs = []
    for s in hardcoded_sources:
        docs.append({
            "id": str(uuid.uuid4()),
            "name": s["name"],
            "url": s["url"],
            "category": s["category"],
            "tag": s["tag"],
            "enabled": True,
            "type": _classify(s["url"]),
            "notes": None,
            "created_at": now,
            "updated_at": now,
            "last_fetched_at": None,
            "last_status": None,
            "last_count": None,
        })
    if docs:
        await db.feed_sources.insert_many(docs)
    logger.info("Seeded %d feed sources into db.feed_sources", len(docs))
    return len(docs)


async def load_enabled_sources(db) -> List[dict]:
    """Used by refresh_all_feeds() — returns dicts shaped like the legacy
    RSS_SOURCES entries so the existing fetch pipeline is untouched."""
    docs = await db.feed_sources.find({"enabled": True}, {"_id": 0}).to_list(1000)
    return [
        {"name": d["name"], "url": d["url"], "category": d["category"], "tag": d["tag"], "id": d["id"]}
        for d in docs
    ]


async def record_fetch_result(db, source_id: str, status: str, count: int) -> None:
    """Called after each fetch attempt to surface health in the dashboard."""
    await db.feed_sources.update_one(
        {"id": source_id},
        {"$set": {
            "last_fetched_at": _now_iso(),
            "last_status": status,
            "last_count": count,
        }},
    )


# ---------------------------------------------------------------------------
# Router (mounted under /api by server.py)
# ---------------------------------------------------------------------------
def attach(api_router: APIRouter, db, allowed_categories: List[str]) -> None:

    @api_router.get("/editor/sources", response_model=List[Source])
    async def list_sources(
        enabled: Optional[bool] = None,
        category: Optional[str] = None,
        q: Optional[str] = Query(default=None, max_length=120),
        editor: dict = Depends(require_editor),
    ):
        query: dict = {}
        if enabled is not None:
            query["enabled"] = enabled
        if category and category != "all":
            query["category"] = category
        if q:
            query["name"] = {"$regex": q, "$options": "i"}
        docs = await db.feed_sources.find(query, {"_id": 0}).sort("name", 1).to_list(1000)
        return [_to_public(d) for d in docs]

    @api_router.get("/editor/sources/stats")
    async def source_stats(editor: dict = Depends(require_editor)):
        total = await db.feed_sources.count_documents({})
        enabled = await db.feed_sources.count_documents({"enabled": True})
        by_type = {
            t: await db.feed_sources.count_documents({"type": t})
            for t in ("direct", "google_news", "catchall")
        }
        # Articles per category from the live news collection
        pipeline = [{"$group": {"_id": "$category", "n": {"$sum": 1}}}]
        articles_by_cat = {d["_id"]: d["n"] async for d in db.articles.aggregate(pipeline)}
        # Feeds per category
        pipeline2 = [{"$group": {"_id": "$category", "n": {"$sum": 1}}}]
        feeds_by_cat = {d["_id"]: d["n"] async for d in db.feed_sources.aggregate(pipeline2)}
        return {
            "total": total,
            "enabled": enabled,
            "disabled": total - enabled,
            "by_type": by_type,
            "feeds_by_category": feeds_by_cat,
            "articles_by_category": articles_by_cat,
            "categories": allowed_categories,
        }

    @api_router.post("/editor/sources", response_model=Source)
    async def create_source(payload: SourceIn, editor: dict = Depends(require_editor)):
        if payload.category not in allowed_categories:
            raise HTTPException(400, f"Unknown category. Pick one of: {', '.join(allowed_categories)}")
        # Reject duplicates by URL
        exists = await db.feed_sources.find_one({"url": payload.url})
        if exists:
            raise HTTPException(409, f"That URL is already configured as '{exists['name']}'")
        now = _now_iso()
        doc = {
            "id": str(uuid.uuid4()),
            **payload.model_dump(),
            "type": _classify(payload.url),
            "created_at": now,
            "updated_at": now,
            "last_fetched_at": None,
            "last_status": None,
            "last_count": None,
        }
        await db.feed_sources.insert_one(doc)
        return _to_public(doc)

    @api_router.patch("/editor/sources/{source_id}", response_model=Source)
    async def update_source(source_id: str, payload: SourcePatch, editor: dict = Depends(require_editor)):
        existing = await db.feed_sources.find_one({"id": source_id})
        if not existing:
            raise HTTPException(404, "Source not found")
        update = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None or k == "notes"}
        if update.get("category") and update["category"] not in allowed_categories:
            raise HTTPException(400, "Unknown category")
        if update.get("url"):
            update["type"] = _classify(update["url"])
        update["updated_at"] = _now_iso()
        await db.feed_sources.update_one({"id": source_id}, {"$set": update})
        doc = await db.feed_sources.find_one({"id": source_id}, {"_id": 0})
        return _to_public(doc)

    @api_router.post("/editor/sources/{source_id}/toggle", response_model=Source)
    async def toggle_source(source_id: str, editor: dict = Depends(require_editor)):
        doc = await db.feed_sources.find_one({"id": source_id})
        if not doc:
            raise HTTPException(404, "Source not found")
        new_state = not bool(doc.get("enabled", True))
        await db.feed_sources.update_one(
            {"id": source_id},
            {"$set": {"enabled": new_state, "updated_at": _now_iso()}},
        )
        doc = await db.feed_sources.find_one({"id": source_id}, {"_id": 0})
        return _to_public(doc)

    @api_router.delete("/editor/sources/{source_id}")
    async def delete_source(source_id: str, editor: dict = Depends(require_editor)):
        res = await db.feed_sources.delete_one({"id": source_id})
        if res.deleted_count == 0:
            raise HTTPException(404, "Source not found")
        return {"ok": True}

    @api_router.post("/editor/sources/{source_id}/test")
    async def test_source(source_id: str, editor: dict = Depends(require_editor)):
        """Live-fetch the feed and return the first 3 items — no DB write."""
        doc = await db.feed_sources.find_one({"id": source_id})
        if not doc:
            raise HTTPException(404, "Source not found")
        return await _live_test(doc["url"])

    @api_router.post("/editor/sources/preview")
    async def preview_url(payload: dict, editor: dict = Depends(require_editor)):
        """Test an arbitrary URL before saving — for the Add Source form."""
        url = (payload or {}).get("url", "").strip()
        if not url:
            raise HTTPException(400, "URL required")
        return await _live_test(url)

    @api_router.post("/editor/sources/google-news-query")
    async def build_google_news_query(payload: dict, editor: dict = Depends(require_editor)):
        """Helper: turn a plain phrase into a Google News RSS URL."""
        q = (payload or {}).get("query", "").strip()
        if not q:
            raise HTTPException(400, "Query phrase required")
        from urllib.parse import quote_plus
        encoded = quote_plus(q)
        url = f"https://news.google.com/rss/search?q={encoded}&hl=en-US&gl=US&ceid=US:en"
        return {"url": url, "preview": await _live_test(url)}


async def _live_test(url: str) -> dict:
    """Shared fetch+parse routine for /test and /preview."""
    try:
        async with httpx.AsyncClient(
            timeout=15.0,
            follow_redirects=True,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; WSDBot/1.0; +https://worldsportsdaily.com)",
                "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
            },
        ) as http:
            r = await http.get(url)
            if r.status_code != 200:
                return {"ok": False, "status": f"HTTP {r.status_code}", "items": []}
            raw = r.content
    except Exception as exc:
        return {"ok": False, "status": f"fetch error: {exc}", "items": []}

    try:
        parsed = feedparser.parse(raw)
    except Exception as exc:
        return {"ok": False, "status": f"parse error: {exc}", "items": []}

    entries = parsed.entries[:3]
    is_google = "news.google.com" in url
    items = []
    for e in entries:
        title = (e.get("title") or "").strip()
        link = e.get("link") or ""
        publisher = None
        if is_google:
            src = e.get("source")
            if src:
                publisher = src.get("title") if isinstance(src, dict) else getattr(src, "title", None)
            if title and " - " in title:
                head, tail = title.rsplit(" - ", 1)
                if len(tail) <= 50 and head:
                    title = head.strip()
        items.append({"title": title, "link": link, "publisher": publisher})
    return {"ok": True, "status": f"{len(parsed.entries)} entries found", "items": items}
