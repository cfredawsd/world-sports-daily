"""Backend tests for World Sports Daily API."""
import os
from pathlib import Path

# Load REACT_APP_BACKEND_URL from frontend/.env so tests run via pytest CLI too.
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")
except Exception:
    pass

import time
import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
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


# --- New tests for keyword `q` filter and limit clamping --------------------

def test_news_q_keyword_match(session):
    """q=tennis returns headlines containing 'tennis' (case-insensitive)."""
    r = session.get(f"{API}/news", params={"q": "tennis", "limit": 100}, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    assert isinstance(data, list)
    # All returned headlines should contain the substring (case-insensitive)
    for a in data:
        assert "tennis" in a["headline"].lower(), f"non-matching headline: {a['headline']}"


def test_news_q_case_insensitive(session):
    """Uppercase q still matches lowercase headlines."""
    r_lo = session.get(f"{API}/news", params={"q": "nfl"}, timeout=30)
    r_up = session.get(f"{API}/news", params={"q": "NFL"}, timeout=30)
    assert r_lo.status_code == 200 and r_up.status_code == 200
    # Same count regardless of case
    assert len(r_lo.json()) == len(r_up.json())


def test_news_q_no_match_empty(session):
    """q with no headline matches returns [] (not error)."""
    r = session.get(f"{API}/news", params={"q": "zzzunlikelykeyword12345"}, timeout=30)
    assert r.status_code == 200
    assert r.json() == []


def test_news_q_regex_special_chars_escaped(session):
    """Regex metacharacters in q must be escaped (no 500)."""
    # `.*` would otherwise match everything; with escaping it should match
    # nothing (no headline contains the literal substring '.*').
    r = session.get(f"{API}/news", params={"q": ".*"}, timeout=30)
    assert r.status_code == 200, r.text
    assert r.json() == []


def test_news_limit_clamped_to_200(session):
    """Asking for limit=99999 should return at most 200 articles."""
    r = session.get(f"{API}/news", params={"limit": 99999}, timeout=30)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) <= 200, f"limit not clamped, got {len(data)}"


def test_news_category_and_q_combined(session):
    """Combining category + q narrows results to both filters."""
    r = session.get(f"{API}/news", params={"category": "soccer", "q": "the", "limit": 50}, timeout=30)
    assert r.status_code == 200
    for a in r.json():
        assert a["category"] == "soccer"
        assert "the" in a["headline"].lower()


# --- AdPartner application endpoint -----------------------------------------

def test_adpartner_apply_valid(session):
    """Valid payload returns 200 with {ok:true, id:<uuid>} and persists in DB."""
    payload = {
        "publication": "TEST_Trail Beat Magazine",
        "contact_name": "TEST Sam Reporter",
        "email": "TEST_sam@trailbeat.example",
        "role": "Editor",
        "website": "https://trailbeat.example",
        "rss_url": "https://trailbeat.example/rss",
        "sports": ["Trail", "Running"],
        "partnership_type": "Curated promotion (our slotting engine boosts your beat)",
        "message": "We cover ultras and skyrunning in the Alps.",
    }
    r = session.post(f"{API}/adpartner/apply", json=payload, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("ok") is True
    assert isinstance(data.get("id"), str)
    assert len(data["id"]) >= 16


def test_adpartner_apply_minimal_required_only(session):
    """Only required fields → 200; sports defaults to []."""
    payload = {
        "publication": "TEST_Minimal Pub",
        "contact_name": "TEST Min",
        "email": "TEST_min@example.com",
    }
    r = session.post(f"{API}/adpartner/apply", json=payload, timeout=30)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("ok") is True
    assert "id" in data


def test_adpartner_apply_invalid_email(session):
    """Email without @ → 400 'Invalid email address'."""
    payload = {
        "publication": "TEST_Bad Email Pub",
        "contact_name": "TEST Bad",
        "email": "badmail",
    }
    r = session.post(f"{API}/adpartner/apply", json=payload, timeout=30)
    assert r.status_code == 400, r.text
    detail = r.json().get("detail", "")
    assert "Invalid email" in detail


def test_adpartner_apply_missing_publication(session):
    payload = {"contact_name": "TEST X", "email": "TEST_x@example.com"}
    r = session.post(f"{API}/adpartner/apply", json=payload, timeout=30)
    assert r.status_code == 422


def test_adpartner_apply_missing_contact_name(session):
    payload = {"publication": "TEST_NoName", "email": "TEST_x@example.com"}
    r = session.post(f"{API}/adpartner/apply", json=payload, timeout=30)
    assert r.status_code == 422


def test_adpartner_apply_missing_email(session):
    payload = {"publication": "TEST_NoEmail", "contact_name": "TEST Y"}
    r = session.post(f"{API}/adpartner/apply", json=payload, timeout=30)
    assert r.status_code == 422


def test_adpartner_apply_empty_publication_rejected(session):
    """Empty string for publication violates min_length=1 → 422."""
    payload = {"publication": "", "contact_name": "TEST Z", "email": "TEST_z@example.com"}
    r = session.post(f"{API}/adpartner/apply", json=payload, timeout=30)
    assert r.status_code == 422

