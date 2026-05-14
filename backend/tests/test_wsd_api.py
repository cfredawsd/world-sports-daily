"""Backend tests for World Sports Daily API."""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://prototype-launch-2.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

CATEGORIES = ["football", "basketball", "soccer", "running", "trail", "motorsports", "esports", "niche"]


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session", autouse=True)
def ensure_seed(session):
    """Trigger /api/news/refresh once and wait for articles to appear."""
    try:
        r = session.post(f"{API}/news/refresh", timeout=120)
        print("refresh status:", r.status_code, r.text[:200])
    except Exception as e:
        print("refresh exception:", e)
    # wait for db to have something
    for _ in range(10):
        r = session.get(f"{API}/news", timeout=30)
        if r.status_code == 200 and len(r.json()) > 0:
            return
        time.sleep(2)


def test_root(session):
    r = session.get(f"{API}/", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert "name" in data and "version" in data
    assert data["name"] == "World Sports Daily API"


def test_news_list(session):
    r = session.get(f"{API}/news", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) > 0
    a = data[0]
    for f in ("id", "headline", "url", "image", "source", "tag", "category", "published_at", "clicks_24h"):
        assert f in a, f"missing field {f}"


def test_news_refresh_upserted(session):
    r = session.post(f"{API}/news/refresh", timeout=120)
    assert r.status_code == 200
    data = r.json()
    assert data.get("ok") is True
    assert data.get("upserted", 0) > 50, f"only upserted {data.get('upserted')}"


@pytest.mark.parametrize("cat", CATEGORIES)
def test_news_by_category(session, cat):
    r = session.get(f"{API}/news", params={"category": cat}, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    assert isinstance(data, list)
    for a in data:
        assert a["category"] == cat


def test_news_invalid_category(session):
    r = session.get(f"{API}/news", params={"category": "invalid"}, timeout=30)
    assert r.status_code == 400


def test_click_invalid_id(session):
    r = session.post(f"{API}/news/click", json={"article_id": "doesnotexist123"}, timeout=30)
    assert r.status_code == 404


def test_click_valid_and_most_visited(session):
    r = session.get(f"{API}/news", timeout=30)
    assert r.status_code == 200
    arts = r.json()
    assert len(arts) >= 2
    a1, a2 = arts[0], arts[1]
    # Click a2 more times than a1
    for _ in range(2):
        rc = session.post(f"{API}/news/click", json={"article_id": a1["id"]}, timeout=30)
        assert rc.status_code == 200
    for _ in range(5):
        rc = session.post(f"{API}/news/click", json={"article_id": a2["id"]}, timeout=30)
        assert rc.status_code == 200
    r = session.get(f"{API}/news/most-visited", timeout=30)
    assert r.status_code == 200
    mv = r.json()
    assert isinstance(mv, list) and len(mv) >= 1
    ids = [x["id"] for x in mv]
    assert a2["id"] in ids
    # a2 should rank before a1
    if a1["id"] in ids:
        assert ids.index(a2["id"]) < ids.index(a1["id"])


def test_scores_live(session):
    r = session.get(f"{API}/scores/live", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list) and len(data) >= 1
    s = data[0]
    for f in ("home", "away", "score", "status", "league"):
        assert f in s


def test_categories(session):
    r = session.get(f"{API}/categories", timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert data["categories"] == CATEGORIES
    assert isinstance(data["counts"], dict)
    assert len(data["counts"]) == 8
