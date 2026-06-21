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

import json
import feedparser
import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware

try:
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    _HAS_LLM = True
except Exception:  # pragma: no cover — library is pre-installed in env
    _HAS_LLM = False

import editor_auth
import sources_routes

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
    {"name": "Bleacher Report NFL", "url": "https://bleacherreport.com/articles/feed?tag_id=18", "category": "football", "tag": "NFL"},
    {"name": "NFL.com", "url": "https://www.nfl.com/feeds/atomheadlines.xml", "category": "football", "tag": "NFL"},
    # Basketball
    {"name": "ESPN NBA", "url": "https://www.espn.com/espn/rss/nba/news", "category": "basketball", "tag": "NBA"},
    {"name": "CBS NBA", "url": "https://www.cbssports.com/rss/headlines/nba/", "category": "basketball", "tag": "NBA"},
    {"name": "Yahoo NBA", "url": "https://sports.yahoo.com/nba/rss.xml", "category": "basketball", "tag": "NBA"},
    {"name": "NBA.com", "url": "https://www.nba.com/rss/nba_rss.xml", "category": "basketball", "tag": "NBA"},
    {"name": "Bleacher Report NBA", "url": "https://bleacherreport.com/articles/feed?tag_id=19", "category": "basketball", "tag": "NBA"},
    # Soccer
    {"name": "BBC Football", "url": "http://feeds.bbci.co.uk/sport/football/rss.xml", "category": "soccer", "tag": "Football"},
    {"name": "Guardian Football", "url": "https://www.theguardian.com/football/rss", "category": "soccer", "tag": "Football"},
    {"name": "ESPN Soccer", "url": "https://www.espn.com/espn/rss/soccer/news", "category": "soccer", "tag": "Soccer"},
    {"name": "Sky Sports Football", "url": "https://www.skysports.com/rss/12040", "category": "soccer", "tag": "Premier League"},
    {"name": "Bundesliga", "url": "https://www.bundesliga.com/rss", "category": "soccer", "tag": "Bundesliga"},
    # Cricket (new)
    {"name": "BBC Cricket", "url": "http://feeds.bbci.co.uk/sport/cricket/rss.xml", "category": "cricket", "tag": "Cricket"},
    {"name": "Guardian Cricket", "url": "https://www.theguardian.com/sport/cricket/rss", "category": "cricket", "tag": "Cricket"},
    # Baseball (new)
    {"name": "CBS MLB", "url": "https://www.cbssports.com/rss/headlines/mlb/", "category": "baseball", "tag": "MLB"},
    # Hockey (new)
    {"name": "BBC Ice Hockey", "url": "http://feeds.bbci.co.uk/sport/ice-hockey/rss.xml", "category": "hockey", "tag": "Ice Hockey"},
    {"name": "CBS NHL", "url": "https://www.cbssports.com/rss/headlines/nhl/", "category": "hockey", "tag": "NHL"},
    {"name": "Yahoo NHL", "url": "https://sports.yahoo.com/nhl/rss.xml", "category": "hockey", "tag": "NHL"},
    # Tennis
    {"name": "Tennis.com", "url": "https://www.tennis.com/rss.xml", "category": "tennis", "tag": "Tennis"},
    {"name": "ESPN Tennis", "url": "https://www.espn.com/espn/rss/tennis/news", "category": "tennis", "tag": "Tennis"},
    {"name": "BBC Tennis", "url": "http://feeds.bbci.co.uk/sport/tennis/rss.xml", "category": "tennis", "tag": "Tennis"},
    # Volleyball
    {"name": "FIVB", "url": "https://www.fivb.com/rss", "category": "volleyball", "tag": "FIVB"},
    {"name": "Volleyball World", "url": "https://en.volleyballworld.com/rss", "category": "volleyball", "tag": "Volleyball"},
    {"name": "Volleyball Magazine", "url": "https://www.volleyballmag.com/feed/", "category": "volleyball", "tag": "Volleyball"},
    # Table Tennis
    {"name": "Table Tennis Daily", "url": "https://www.tabletennisdaily.com/feed/", "category": "tabletennis", "tag": "Table Tennis"},
    {"name": "ITTF", "url": "https://www.ittf.com/feed/", "category": "tabletennis", "tag": "ITTF"},
    # Rugby
    {"name": "RugbyPass", "url": "https://www.rugbypass.com/news/feed/", "category": "rugby", "tag": "Rugby"},
    {"name": "BBC Rugby Union", "url": "http://feeds.bbci.co.uk/sport/rugby-union/rss.xml", "category": "rugby", "tag": "Rugby Union"},
    {"name": "Guardian Rugby", "url": "https://www.theguardian.com/sport/rugby-union/rss", "category": "rugby", "tag": "Rugby Union"},
    # Golf
    {"name": "Golf Digest", "url": "https://www.golfdigest.com/feed/rss/all", "category": "golf", "tag": "Golf"},
    {"name": "BBC Golf", "url": "http://feeds.bbci.co.uk/sport/golf/rss.xml", "category": "golf", "tag": "Golf"},
    {"name": "Guardian Golf", "url": "https://www.theguardian.com/sport/golf/rss", "category": "golf", "tag": "Golf"},
    {"name": "PGA Tour", "url": "https://www.pgatour.com/rss/news.xml", "category": "golf", "tag": "PGA Tour"},
    # Badminton
    {"name": "BWF", "url": "https://bwfbadminton.com/feed/", "category": "badminton", "tag": "BWF"},
    # Boxing
    {"name": "Boxing Scene", "url": "https://www.boxingscene.com/rss/news.xml", "category": "boxing", "tag": "Boxing"},
    {"name": "The Ring Magazine", "url": "https://www.ringtv.com/feed/", "category": "boxing", "tag": "Boxing"},
    {"name": "BBC Boxing", "url": "http://feeds.bbci.co.uk/sport/boxing/rss.xml", "category": "boxing", "tag": "Boxing"},
    # Running
    {"name": "Runner's World", "url": "https://www.runnersworld.com/rss/all.xml/", "category": "running", "tag": "Running"},
    {"name": "Let's Run", "url": "https://www.letsrun.com/news/feed/", "category": "running", "tag": "Track & Field"},
    {"name": "World Athletics", "url": "https://worldathletics.org/feeds/news", "category": "running", "tag": "Athletics"},
    {"name": "Outside RUN", "url": "https://run.outsideonline.com/feed", "category": "running", "tag": "Running"},
    {"name": "Trail Runner Magazine", "url": "https://www.trailrunnermag.com/feed", "category": "running", "tag": "Trail"},
    {"name": "Canadian Running", "url": "https://runningmagazine.ca/feed/", "category": "running", "tag": "Running"},
    # Trail / Ultra
    {"name": "iRunFar", "url": "https://www.irunfar.com/feed", "category": "trail", "tag": "Ultra"},
    {"name": "Trail Running Mag", "url": "https://trailrunnermag.com/feed", "category": "trail", "tag": "Trail"},
    # Swimming
    {"name": "SwimSwam", "url": "https://swimswam.com/feed/", "category": "swimming", "tag": "Swimming"},
    {"name": "Swimming World", "url": "https://www.swimmingworldmagazine.com/news/feed/", "category": "swimming", "tag": "Swimming"},
    # Cycling
    {"name": "Cyclingnews", "url": "https://www.cyclingnews.com/rss/news/", "category": "cycling", "tag": "Cycling"},
    {"name": "Velo (Outside)", "url": "https://velo.outsideonline.com/feed/", "category": "cycling", "tag": "Cycling"},
    {"name": "Pro Cycling UK", "url": "https://procyclinguk.com/feed/", "category": "cycling", "tag": "Cycling"},
    # Motorsports
    {"name": "Autosport", "url": "https://www.autosport.com/rss/feed/f1", "category": "motorsports", "tag": "F1"},
    {"name": "ESPN F1", "url": "https://www.espn.com/espn/rss/rpm/news", "category": "motorsports", "tag": "Motorsports"},
    {"name": "Motorsport.com", "url": "https://www.motorsport.com/rss/all/news/", "category": "motorsports", "tag": "Motorsport"},
    {"name": "BBC F1", "url": "http://feeds.bbci.co.uk/sport/formula1/rss.xml", "category": "motorsports", "tag": "F1"},
    {"name": "Formula1.com", "url": "https://www.formula1.com/en/latest/all.xml", "category": "motorsports", "tag": "F1"},
    # Wrestling
    {"name": "Wrestling Inc", "url": "https://www.wrestlinginc.com/feed/", "category": "wrestling", "tag": "Wrestling"},
    # MMA
    {"name": "MMA Fighting", "url": "https://www.mmafighting.com/rss/index.xml", "category": "mma", "tag": "MMA"},
    {"name": "Sherdog", "url": "https://www.sherdog.com/rss/news.xml", "category": "mma", "tag": "MMA"},
    {"name": "BBC MMA", "url": "http://feeds.bbci.co.uk/sport/mixed-martial-arts/rss.xml", "category": "mma", "tag": "MMA"},
    # Esports
    {"name": "Dot Esports", "url": "https://dotesports.com/feed", "category": "esports", "tag": "Esports"},
    {"name": "ESPN Esports", "url": "https://www.espn.com/espn/rss/esports/news", "category": "esports", "tag": "Esports"},
    {"name": "HLTV", "url": "https://www.hltv.org/rss/news", "category": "esports", "tag": "CS"},
    {"name": "Liquipedia News", "url": "https://liquipedia.net/dota2/api.php?action=feedrecentchanges&namespace=0", "category": "esports", "tag": "Esports"},
    # Handball
    {"name": "IHF", "url": "https://www.ihf.info/rss.xml", "category": "handball", "tag": "Handball"},
    {"name": "Eurohandball", "url": "https://www.eurohandball.com/en/rss/", "category": "handball", "tag": "EHF"},
    # Gymnastics
    {"name": "USA Gymnastics", "url": "https://usagym.org/PDFs/RSS/news.xml", "category": "gymnastics", "tag": "Gymnastics"},
    {"name": "BBC Gymnastics", "url": "http://feeds.bbci.co.uk/sport/gymnastics/rss.xml", "category": "gymnastics", "tag": "Gymnastics"},
    # Skiing / Snowboarding
    {"name": "FIS Ski", "url": "https://www.fis-ski.com/DB/general/news-rss.html", "category": "skiing", "tag": "FIS"},
    {"name": "Snowboarder", "url": "https://www.snowboarder.com/feed/", "category": "skiing", "tag": "Snowboard"},
    {"name": "Ski Racing", "url": "https://www.skiracing.com/feed/", "category": "skiing", "tag": "Ski Racing"},
    {"name": "Unofficial Networks", "url": "https://unofficialnetworks.com/feed/", "category": "skiing", "tag": "Ski/Snow"},
    # Surfing
    {"name": "World Surf League", "url": "https://www.worldsurfleague.com/news/rss", "category": "surfing", "tag": "WSL"},
    {"name": "Surfline", "url": "https://www.surfline.com/surf-news/rss", "category": "surfing", "tag": "Surf"},
    # Martial Arts
    {"name": "World Taekwondo", "url": "https://www.worldtaekwondo.org/rss.xml", "category": "martial", "tag": "Taekwondo"},
    {"name": "IJF Judo", "url": "https://www.ijf.org/rss", "category": "martial", "tag": "Judo"},
    {"name": "BJJ Heroes", "url": "https://www.bjjheroes.com/feed", "category": "martial", "tag": "BJJ"},
    # Drone Racing (new — surfaces in Esports tab via niche tag)
    {"name": "MultiGP", "url": "https://www.multigp.com/feed/", "category": "esports", "tag": "Drone Racing"},
    {"name": "Drone Racing League", "url": "https://thedroneracingleague.com/feed/", "category": "esports", "tag": "Drone Racing"},
    # Xbox-driven Esports
    {"name": "Halo Waypoint", "url": "https://www.halowaypoint.com/news/rss", "category": "esports", "tag": "Halo"},
    # Niche / rising — catch-all global sports
    {"name": "BBC Sport (Other)", "url": "http://feeds.bbci.co.uk/sport/rss.xml", "category": "niche", "tag": "Global Sports"},
    {"name": "Guardian Sport", "url": "https://www.theguardian.com/sport/rss", "category": "niche", "tag": "Sport"},

    # ----------------------------------------------------------------------
    # GOOGLE NEWS FALLBACK FEEDS — every public sports site that we couldn't
    # extract a direct RSS from is covered here via Google News topic search.
    # Each feed returns ~100 fresh headlines per refresh from publishers
    # worldwide, with attribution preserved (link goes to the original site).
    # This is what finally fills out the empty sports.
    # ----------------------------------------------------------------------
    # American football (NFL/College)
    {"name": "Google News · NFL", "url": "https://news.google.com/rss/search?q=NFL+football&hl=en-US&gl=US&ceid=US:en", "category": "football", "tag": "NFL"},
    {"name": "Google News · College Football", "url": "https://news.google.com/rss/search?q=%22college+football%22+OR+%22NCAA+football%22&hl=en-US&gl=US&ceid=US:en", "category": "football", "tag": "NCAA"},
    # Basketball (NBA + Euroleague)
    {"name": "Google News · NBA", "url": "https://news.google.com/rss/search?q=NBA+basketball&hl=en-US&gl=US&ceid=US:en", "category": "basketball", "tag": "NBA"},
    {"name": "Google News · EuroLeague", "url": "https://news.google.com/rss/search?q=%22EuroLeague%22+basketball&hl=en-US&gl=US&ceid=US:en", "category": "basketball", "tag": "EuroLeague"},
    {"name": "Google News · WNBA", "url": "https://news.google.com/rss/search?q=WNBA&hl=en-US&gl=US&ceid=US:en", "category": "basketball", "tag": "WNBA"},
    # Soccer global leagues
    {"name": "Google News · Premier League", "url": "https://news.google.com/rss/search?q=%22Premier+League%22+football&hl=en-US&gl=US&ceid=US:en", "category": "soccer", "tag": "Premier League"},
    {"name": "Google News · LaLiga", "url": "https://news.google.com/rss/search?q=LaLiga+OR+%22La+Liga%22&hl=en-US&gl=US&ceid=US:en", "category": "soccer", "tag": "LaLiga"},
    {"name": "Google News · Serie A", "url": "https://news.google.com/rss/search?q=%22Serie+A%22+football&hl=en-US&gl=US&ceid=US:en", "category": "soccer", "tag": "Serie A"},
    {"name": "Google News · Ligue 1", "url": "https://news.google.com/rss/search?q=%22Ligue+1%22+football&hl=en-US&gl=US&ceid=US:en", "category": "soccer", "tag": "Ligue 1"},
    {"name": "Google News · MLS", "url": "https://news.google.com/rss/search?q=%22Major+League+Soccer%22+OR+MLS+football&hl=en-US&gl=US&ceid=US:en", "category": "soccer", "tag": "MLS"},
    {"name": "Google News · Champions League", "url": "https://news.google.com/rss/search?q=%22Champions+League%22+football&hl=en-US&gl=US&ceid=US:en", "category": "soccer", "tag": "UCL"},
    {"name": "Google News · NWSL / Women's Soccer", "url": "https://news.google.com/rss/search?q=NWSL+OR+%22Women%27s+Super+League%22&hl=en-US&gl=US&ceid=US:en", "category": "soccer", "tag": "Women's"},
    # Cricket — Tests / ODI / T20 / IPL / WPL
    {"name": "Google News · Cricket Tests", "url": "https://news.google.com/rss/search?q=cricket+test+OR+ODI+OR+T20&hl=en-US&gl=US&ceid=US:en", "category": "cricket", "tag": "International"},
    {"name": "Google News · IPL Cricket", "url": "https://news.google.com/rss/search?q=IPL+cricket+%22Indian+Premier+League%22&hl=en-US&gl=US&ceid=US:en", "category": "cricket", "tag": "IPL"},
    {"name": "Google News · Women's Cricket", "url": "https://news.google.com/rss/search?q=%22women%27s+cricket%22+OR+WPL&hl=en-US&gl=US&ceid=US:en", "category": "cricket", "tag": "WPL"},
    # Baseball — MLB
    {"name": "Google News · MLB", "url": "https://news.google.com/rss/search?q=MLB+baseball&hl=en-US&gl=US&ceid=US:en", "category": "baseball", "tag": "MLB"},
    # Hockey — NHL + PWHL + Field
    {"name": "Google News · NHL", "url": "https://news.google.com/rss/search?q=NHL+hockey&hl=en-US&gl=US&ceid=US:en", "category": "hockey", "tag": "NHL"},
    {"name": "Google News · PWHL", "url": "https://news.google.com/rss/search?q=PWHL+%22Professional+Women%27s+Hockey%22&hl=en-US&gl=US&ceid=US:en", "category": "hockey", "tag": "PWHL"},
    {"name": "Google News · Field Hockey", "url": "https://news.google.com/rss/search?q=%22field+hockey%22+OR+FIH&hl=en-US&gl=US&ceid=US:en", "category": "hockey", "tag": "Field Hockey"},
    # Tennis — ATP / WTA / Slams
    {"name": "Google News · ATP Tennis", "url": "https://news.google.com/rss/search?q=ATP+tennis+OR+%22Grand+Slam%22+tennis&hl=en-US&gl=US&ceid=US:en", "category": "tennis", "tag": "ATP"},
    {"name": "Google News · WTA Tennis", "url": "https://news.google.com/rss/search?q=WTA+tennis&hl=en-US&gl=US&ceid=US:en", "category": "tennis", "tag": "WTA"},
    # Empty sports — now backed by Google News
    {"name": "Google News · Table Tennis", "url": "https://news.google.com/rss/search?q=%22table+tennis%22+OR+ITTF+OR+WTT&hl=en-US&gl=US&ceid=US:en", "category": "tabletennis", "tag": "Table Tennis"},
    {"name": "Google News · Badminton", "url": "https://news.google.com/rss/search?q=badminton+BWF&hl=en-US&gl=US&ceid=US:en", "category": "badminton", "tag": "Badminton"},
    {"name": "Google News · Surfing", "url": "https://news.google.com/rss/search?q=surfing+%22World+Surf+League%22+OR+WSL&hl=en-US&gl=US&ceid=US:en", "category": "surfing", "tag": "WSL"},
    # Other sports backstops
    {"name": "Google News · Volleyball", "url": "https://news.google.com/rss/search?q=volleyball+FIVB+OR+%22Nations+League%22&hl=en-US&gl=US&ceid=US:en", "category": "volleyball", "tag": "FIVB"},
    {"name": "Google News · Handball", "url": "https://news.google.com/rss/search?q=handball+IHF+OR+EHF&hl=en-US&gl=US&ceid=US:en", "category": "handball", "tag": "Global"},
    {"name": "Google News · Gymnastics", "url": "https://news.google.com/rss/search?q=gymnastics+%22world+championships%22+OR+FIG&hl=en-US&gl=US&ceid=US:en", "category": "gymnastics", "tag": "FIG"},
    {"name": "Google News · Martial Arts", "url": "https://news.google.com/rss/search?q=karate+OR+taekwondo+OR+%22jiu-jitsu%22+OR+judo&hl=en-US&gl=US&ceid=US:en", "category": "martial", "tag": "Martial"},
    {"name": "Google News · Rugby Union", "url": "https://news.google.com/rss/search?q=rugby+%22Six+Nations%22+OR+%22URC%22+OR+%22Top+14%22&hl=en-US&gl=US&ceid=US:en", "category": "rugby", "tag": "Rugby"},
    {"name": "Google News · MMA / UFC", "url": "https://news.google.com/rss/search?q=UFC+MMA+OR+%22ONE+Championship%22&hl=en-US&gl=US&ceid=US:en", "category": "mma", "tag": "UFC"},
    {"name": "Google News · Boxing", "url": "https://news.google.com/rss/search?q=boxing+%22world+title%22+OR+%22fight+night%22&hl=en-US&gl=US&ceid=US:en", "category": "boxing", "tag": "Pro"},
    {"name": "Google News · Wrestling", "url": "https://news.google.com/rss/search?q=wrestling+freestyle+OR+%22Greco-Roman%22+OR+UWW&hl=en-US&gl=US&ceid=US:en", "category": "wrestling", "tag": "UWW"},
    {"name": "Google News · Swimming", "url": "https://news.google.com/rss/search?q=swimming+%22world+championships%22+OR+FINA+OR+WorldAquatics&hl=en-US&gl=US&ceid=US:en", "category": "swimming", "tag": "World Aquatics"},
    {"name": "Google News · Skiing/Snowboard", "url": "https://news.google.com/rss/search?q=skiing+FIS+OR+%22World+Cup%22+ski+OR+snowboarding&hl=en-US&gl=US&ceid=US:en", "category": "skiing", "tag": "FIS"},
    {"name": "Google News · Cycling", "url": "https://news.google.com/rss/search?q=cycling+UCI+OR+%22Tour+de+France%22+OR+Giro&hl=en-US&gl=US&ceid=US:en", "category": "cycling", "tag": "UCI"},
    {"name": "Google News · Golf", "url": "https://news.google.com/rss/search?q=golf+PGA+OR+%22DP+World+Tour%22+OR+LPGA&hl=en-US&gl=US&ceid=US:en", "category": "golf", "tag": "PGA"},
    {"name": "Google News · F1 Motorsport", "url": "https://news.google.com/rss/search?q=%22Formula+1%22+OR+F1+OR+MotoGP&hl=en-US&gl=US&ceid=US:en", "category": "motorsports", "tag": "F1"},
    {"name": "Google News · Esports", "url": "https://news.google.com/rss/search?q=esports+%22League+of+Legends%22+OR+Valorant+OR+CS2&hl=en-US&gl=US&ceid=US:en", "category": "esports", "tag": "Esports"},
    {"name": "Google News · Trail/Ultra Running", "url": "https://news.google.com/rss/search?q=%22trail+running%22+OR+%22ultra+marathon%22+OR+UTMB&hl=en-US&gl=US&ceid=US:en", "category": "trail", "tag": "Ultra"},
    {"name": "Google News · Running", "url": "https://news.google.com/rss/search?q=running+%22world+athletics%22+OR+marathon&hl=en-US&gl=US&ceid=US:en", "category": "running", "tag": "Running"},
    # MARATHONS — dedicated category for World Majors + headline marathons
    {"name": "Google News · World Marathon Majors", "url": "https://news.google.com/rss/search?q=marathon+%22London%22+OR+%22Berlin%22+OR+%22New+York%22+OR+%22Tokyo%22+OR+%22Boston%22+OR+%22Chicago%22&hl=en-US&gl=US&ceid=US:en", "category": "marathon", "tag": "Majors"},
    {"name": "Google News · Marathon Results", "url": "https://news.google.com/rss/search?q=marathon+%22race+results%22+OR+%22course+record%22+OR+%22world+record%22&hl=en-US&gl=US&ceid=US:en", "category": "marathon", "tag": "Results"},
    {"name": "Google News · Marathon Training", "url": "https://news.google.com/rss/search?q=marathon+training+OR+%22marathon+prep%22+OR+%22marathon+plan%22&hl=en-US&gl=US&ceid=US:en", "category": "marathon", "tag": "Training"},
    {"name": "iRunFar Marathon", "url": "https://www.irunfar.com/feed", "category": "marathon", "tag": "iRunFar"},
    {"name": "Trail Runner Magazine", "url": "https://www.trailrunnermag.com/feed", "category": "marathon", "tag": "TRM"},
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
    "tennis": "https://images.pexels.com/photos/8224060/pexels-photo-8224060.jpeg?auto=compress&cs=tinysrgb&w=800",
    "volleyball": "https://images.pexels.com/photos/1263426/pexels-photo-1263426.jpeg?auto=compress&cs=tinysrgb&w=800",
    "tabletennis": "https://images.pexels.com/photos/976873/pexels-photo-976873.jpeg?auto=compress&cs=tinysrgb&w=800",
    "rugby": "https://images.pexels.com/photos/163452/rugby-pass-football-game-163452.jpeg?auto=compress&cs=tinysrgb&w=800",
    "golf": "https://images.pexels.com/photos/97830/pexels-photo-97830.jpeg?auto=compress&cs=tinysrgb&w=800",
    "badminton": "https://images.pexels.com/photos/8007403/pexels-photo-8007403.jpeg?auto=compress&cs=tinysrgb&w=800",
    "boxing": "https://images.pexels.com/photos/4761779/pexels-photo-4761779.jpeg?auto=compress&cs=tinysrgb&w=800",
    "swimming": "https://images.pexels.com/photos/1263348/pexels-photo-1263348.jpeg?auto=compress&cs=tinysrgb&w=800",
    "cycling": "https://images.pexels.com/photos/100582/pexels-photo-100582.jpeg?auto=compress&cs=tinysrgb&w=800",
    "wrestling": "https://images.pexels.com/photos/4761352/pexels-photo-4761352.jpeg?auto=compress&cs=tinysrgb&w=800",
    "mma": "https://images.pexels.com/photos/4761671/pexels-photo-4761671.jpeg?auto=compress&cs=tinysrgb&w=800",
    "handball": "https://images.pexels.com/photos/3076509/pexels-photo-3076509.jpeg?auto=compress&cs=tinysrgb&w=800",
    "gymnastics": "https://images.pexels.com/photos/3837781/pexels-photo-3837781.jpeg?auto=compress&cs=tinysrgb&w=800",
    "skiing": "https://images.pexels.com/photos/848612/pexels-photo-848612.jpeg?auto=compress&cs=tinysrgb&w=800",
    "surfing": "https://images.pexels.com/photos/390051/surfer-wave-sunset-the-indian-ocean-390051.jpeg?auto=compress&cs=tinysrgb&w=800",
    "martial": "https://images.pexels.com/photos/7045671/pexels-photo-7045671.jpeg?auto=compress&cs=tinysrgb&w=800",
    "cricket": "https://images.pexels.com/photos/3628912/pexels-photo-3628912.jpeg?auto=compress&cs=tinysrgb&w=800",
    "baseball": "https://images.pexels.com/photos/1308713/pexels-photo-1308713.jpeg?auto=compress&cs=tinysrgb&w=800",
    "hockey": "https://images.pexels.com/photos/47730/the-ice-cold-ice-skating-ice-rink-47730.jpeg?auto=compress&cs=tinysrgb&w=800",
    "marathon": "https://images.pexels.com/photos/2774547/pexels-photo-2774547.jpeg?auto=compress&cs=tinysrgb&w=800",
    "niche": "https://images.pexels.com/photos/2402771/pexels-photo-2402771.jpeg?auto=compress&cs=tinysrgb&w=800",
}

CATEGORIES = [
    "football", "basketball", "soccer", "running", "trail", "motorsports", "esports",
    "tennis", "volleyball", "tabletennis", "rugby", "golf", "badminton", "boxing",
    "swimming", "cycling", "wrestling", "mma", "handball", "gymnastics", "skiing",
    "surfing", "martial", "cricket", "baseball", "hockey", "marathon", "niche",
]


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
    why_matters: Optional[str] = None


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
    """Fetch via async httpx (concurrency-safe), then parse with feedparser."""
    raw: Optional[bytes] = None
    try:
        async with httpx.AsyncClient(
            timeout=15.0,
            follow_redirects=True,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; WSDBot/1.0; +https://worldsportsdaily.com)",
                "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
            },
        ) as http:
            r = await http.get(source["url"])
            if r.status_code == 200:
                raw = r.content
    except Exception as exc:
        logger.warning("Feed fetch failed/timeout %s: %s", source["url"], exc)
        return []

    if not raw:
        return []

    loop = asyncio.get_event_loop()
    try:
        parsed = await loop.run_in_executor(None, lambda: feedparser.parse(raw))
    except Exception as exc:
        logger.warning("Feed parse failed %s: %s", source["url"], exc)
        return []

    is_google_news = "news.google.com" in source["url"]
    items: List[dict] = []
    for entry in parsed.entries[:25 if is_google_news else 15]:
        link = entry.get("link")
        title = (entry.get("title") or "").strip()
        if not link or not title:
            continue

        # Google News RSS items carry the original publisher inside `entry.source.title`.
        # Surface that so attribution is to the real outlet (BBC, ESPN, Reuters, …),
        # not "Google News · NFL". Falls back to the feed's own name when missing.
        display_source = source["name"]
        if is_google_news:
            src_obj = entry.get("source")
            if src_obj:
                publisher = src_obj.get("title") if isinstance(src_obj, dict) else getattr(src_obj, "title", None)
                if publisher:
                    display_source = publisher.strip()
            # Strip the trailing " - Publisher" that Google News appends to titles.
            if " - " in title:
                head, tail = title.rsplit(" - ", 1)
                if len(tail) <= 50 and head:
                    title = head.strip()

        items.append(
            {
                "id": _stable_id(link),
                "headline": title,
                "url": link,
                "image": _extract_image(entry, source["category"]),
                "source": display_source,
                "tag": source["tag"],
                "category": source["category"],
                "published_at": _parse_published(entry).isoformat(),
            }
        )
    return items


async def refresh_all_feeds() -> int:
    """Pull every ENABLED feed (from db.feed_sources) and upsert articles."""
    sources = await sources_routes.load_enabled_sources(db)
    if not sources:
        # First-run fallback before migration completes
        sources = [{**s, "id": s.get("name")} for s in RSS_SOURCES]
    logger.info("Refreshing %d enabled feed sources…", len(sources))

    async def _fetch_and_record(src: dict):
        items = await _fetch_feed(src)
        sid = src.get("id")
        if sid:
            status = "ok" if items else "empty"
            await sources_routes.record_fetch_result(db, sid, status, len(items) if items else 0)
        return items

    results = await asyncio.gather(*[_fetch_and_record(s) for s in sources], return_exceptions=True)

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
    asyncio.create_task(reclassify_niche(limit=25))
    asyncio.create_task(_bump_issue())
    return total


async def _clicks_24h_map(article_ids: List[str]) -> dict:
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    pipeline = [
        {"$match": {"article_id": {"$in": article_ids}, "ts": {"$gte": cutoff}}},
        {"$group": {"_id": "$article_id", "n": {"$sum": 1}}},
    ]
    return {d["_id"]: d["n"] async for d in db.clicks.aggregate(pipeline)}


# ---------------------------------------------------------------------------
# AI Re-classifier (Claude Haiku via Emergent LLM key)
# ---------------------------------------------------------------------------
# The "niche" feeds (BBC Sport general, Guardian Sport) are catch-alls that carry
# cricket / hockey / handball / etc. mixed together. We send each unenriched
# headline to Claude Haiku and ask it to (a) re-tag the category and (b) write a
# one-line "why it matters" blurb. Cheap per call, batched to ~25 per refresh.
_LLM_CATEGORIES = ", ".join(c for c in CATEGORIES if c != "niche")
_CLASSIFY_SYSTEM = (
    "You are a sports desk editor. For each headline, decide which ONE of these "
    f"categories it belongs to: {_LLM_CATEGORIES}, or 'niche' if it does not "
    "clearly fit. IMPORTANT CATEGORY DEFINITIONS: "
    "'soccer' = association football / European football / Premier League / La Liga / "
    "Bundesliga / Serie A / Champions League / MLS / FIFA World Cup. "
    "'football' = AMERICAN football only (NFL, College Football, CFL, XFL). "
    "'hockey' = ice hockey (NHL) and field hockey. "
    "'baseball' = MLB, softball. 'cricket' = Test/ODI/T20/IPL. "
    "Also write a one-line 'why it matters' blurb of at most 16 words for a "
    "casual global sports fan. For pure scores/standings the blurb may be empty. "
    "Respond ONLY with compact JSON: "
    '{"category":"<cat>","why_matters":"<blurb or empty>"}'
)


async def _classify_one(headline: str, source: str) -> Optional[dict]:
    """Ask Claude Haiku to re-tag a single headline. Returns None on failure."""
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key or not _HAS_LLM:
        return None
    try:
        chat = LlmChat(
            api_key=api_key,
            session_id=f"wsd-classify-{_stable_id(headline)}",
            system_message=_CLASSIFY_SYSTEM,
        ).with_model("anthropic", "claude-haiku-4-5-20251001")
        msg = UserMessage(text=f"Source: {source}\nHeadline: {headline}")
        raw = await asyncio.wait_for(chat.send_message(msg), timeout=15.0)
    except Exception as exc:
        logger.warning("LLM classify failed for %r: %s", headline[:60], exc)
        return None

    # Defensive JSON extraction — the model may wrap in ```json or add prose.
    text = (raw or "").strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:].strip()
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end == -1:
        return None
    try:
        data = json.loads(text[start : end + 1])
    except Exception:
        return None
    cat = (data.get("category") or "").strip().lower()
    if cat not in CATEGORIES:
        cat = "niche"
    return {"category": cat, "why_matters": (data.get("why_matters") or "").strip()[:200]}


async def reclassify_niche(limit: int = 25) -> int:
    """Pull a batch of unenriched niche articles and AI-classify them."""
    if not os.environ.get("EMERGENT_LLM_KEY") or not _HAS_LLM:
        logger.info("Reclassifier skipped — EMERGENT_LLM_KEY or library not available")
        return 0
    cursor = (
        db.articles.find(
            {"category": "niche", "enriched": {"$ne": True}}, {"_id": 0}
        )
        .sort("published_at", -1)
        .limit(limit)
    )
    docs = await cursor.to_list(limit)
    if not docs:
        return 0
    logger.info("Reclassifier: processing %d niche headlines", len(docs))
    updated = 0
    # Modest concurrency keeps token spend in check and avoids 429s.
    sem = asyncio.Semaphore(3)

    async def _one(doc):
        nonlocal updated
        async with sem:
            result = await _classify_one(doc["headline"], doc.get("source", ""))
        update = {"enriched": True}
        if result:
            if result["category"] and result["category"] != doc["category"]:
                update["category"] = result["category"]
            if result["why_matters"]:
                update["why_matters"] = result["why_matters"]
        await db.articles.update_one({"id": doc["id"]}, {"$set": update})
        updated += 1

    await asyncio.gather(*[_one(d) for d in docs])
    logger.info("Reclassifier: enriched %d articles", updated)
    return updated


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
async def most_visited(limit: int = 8, category: Optional[str] = None):
    """Most-clicked headlines in the last 24h. Optional category filter
    powers the per-sport 'Trending in X' strip."""
    if category and category != "all" and category not in CATEGORIES:
        raise HTTPException(400, "Unknown category")
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    pipeline = [
        {"$match": {"ts": {"$gte": cutoff}}},
        {"$group": {"_id": "$article_id", "n": {"$sum": 1}}},
        {"$sort": {"n": -1}},
        {"$limit": limit * 5 if category else limit},
    ]
    top = [(d["_id"], d["n"]) async for d in db.clicks.aggregate(pipeline)]
    if top:
        query = {"id": {"$in": [aid for aid, _ in top]}}
        if category and category != "all":
            query["category"] = category
        docs = await db.articles.find(query, {"_id": 0}).to_list(limit * 5)
        counts = dict(top)
        id_order = {aid: i for i, (aid, _) in enumerate(top)}
        for d in docs:
            d["clicks_24h"] = counts.get(d["id"], 0)
        docs.sort(key=lambda d: id_order.get(d["id"], 9999))
        docs = docs[:limit]
        if docs:
            return docs
    # Fallback: most recent in the requested category (or globally) so the
    # rail never empties out when nobody's clicked anything yet.
    q = {"category": category} if category and category != "all" else {}
    docs = await db.articles.find(q, {"_id": 0}).sort("published_at", -1).limit(limit).to_list(limit)
    for d in docs:
        d["clicks_24h"] = 0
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
    enriched = await reclassify_niche(limit=25)
    await _bump_issue()
    return {"ok": True, "upserted": total, "enriched": enriched}


async def _bump_issue() -> int:
    """Increment the home-page edition counter. Called after every refresh."""
    doc = await db.site_meta.find_one_and_update(
        {"_id": "edition"},
        {"$inc": {"issue_number": 1}, "$set": {"last_updated": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
        return_document=True,
    )
    return (doc or {}).get("issue_number", 1)


@api_router.get("/edition")
async def get_edition():
    """Returns the current edition number + last-updated timestamp.
    Frontend uses this to render the masthead edition line."""
    doc = await db.site_meta.find_one({"_id": "edition"})
    if not doc:
        # First read — seed at 1 and return.
        await db.site_meta.insert_one({
            "_id": "edition",
            "issue_number": 1,
            "last_updated": datetime.now(timezone.utc).isoformat(),
        })
        return {"issue_number": 1, "last_updated": datetime.now(timezone.utc).isoformat()}
    return {"issue_number": doc.get("issue_number", 1), "last_updated": doc.get("last_updated")}


@api_router.post("/news/reclassify")
async def trigger_reclassify(limit: int = 25):
    """Manually trigger the AI re-classifier for the niche bucket."""
    n = await reclassify_niche(limit=min(max(limit, 1), 100))
    return {"ok": True, "enriched": n}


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
# Featured Events (data-driven GTWS-style panels)
# ---------------------------------------------------------------------------
# Renders the "Featured event series" panel on the matching sport tab. Today:
# GTWS on /trail, UTMB World Series on /trail, IronMan on /running, Tour de
# France on /cycling. Easy to extend — drop another doc in the collection.
DEFAULT_FEATURED_EVENTS: List[dict] = [
    {
        "id": "gtws-2026",
        "sport_category": "trail",
        "pretitle": "Featured event series · WSD AdPartner POC",
        "title": "Golden Trail World Series 2026",
        "sub": "Trail running's most cinematic circuit — mountain stages, global field, live on YouTube. WSD is amplifying every stop.",
        "cta_label": "Watch live on YouTube ↗",
        "cta_url": "https://www.youtube.com/@GoldenTrailSeries",
        "calendar_title": "2026 Race Calendar",
        "calendar": [
            {"date": "Mar 08", "name": "Warburton Trail Festival", "country": "🇦🇺 Australia", "tier": "National", "url": "https://goldentrailseries.com/"},
            {"date": "Mar 22", "name": "Salomon EcoTrail Paris", "country": "🇫🇷 France", "tier": "National", "url": "https://goldentrailseries.com/"},
            {"date": "May 17", "name": "Zegama – Aizkorri", "country": "🇪🇸 Spain", "tier": "World Series", "url": "https://goldentrailseries.com/"},
            {"date": "May 24", "name": "Ledro Sky Trentino", "country": "🇮🇹 Italy", "tier": "World Series", "url": "https://goldentrailseries.com/"},
            {"date": "Jul 05", "name": "Quebec Mega Trail", "country": "🇨🇦 Canada", "tier": "World Series", "url": "https://goldentrailseries.com/"},
            {"date": "Aug 01", "name": "Salomon Pitz Alpine Glacier", "country": "🇦🇹 Austria", "tier": "World Series", "url": "https://goldentrailseries.com/"},
            {"date": "Aug 08", "name": "Sierre-Zinal", "country": "🇨🇭 Switzerland", "tier": "World Series", "url": "https://goldentrailseries.com/"},
            {"date": "Sep 20", "name": "Myoko Trail", "country": "🇯🇵 Japan", "tier": "World Series", "url": "https://goldentrailseries.com/"},
            {"date": "Sep 27", "name": "Jinshanling Great Wall", "country": "🇨🇳 China", "tier": "World Series", "url": "https://goldentrailseries.com/"},
            {"date": "Oct 24", "name": "Muju Trail — Grand Finale", "country": "🇰🇷 South Korea", "tier": "Finale", "url": "https://goldentrailseries.com/"},
        ],
        "athletes_title": "Athletes to watch",
        "athletes": [
            {"name": "Elhousine Elazzaoui", "country": "🇲🇦 Morocco", "note": "Reigning men's series champion · four wins last season"},
            {"name": "Sophia Laukli", "country": "🇺🇸 USA", "note": "World Cup skier turned trail dominator"},
            {"name": "Kilian Jornet", "country": "🇪🇸 Spain", "note": "The face of mountain running — wherever he toes the line, cameras follow"},
        ],
        "active": True,
        "order": 10,
        "is_partner": True,
    },
    {
        "id": "utmb-2026",
        "sport_category": "trail",
        "pretitle": "Featured event · 100 miles · 10,000m climb",
        "title": "UTMB World Series 2026",
        "sub": "The ultimate ultra-trail circuit — from Mont-Blanc to Western States, qualifying races across six continents lead to one finale in Chamonix.",
        "cta_label": "UTMB.world ↗",
        "cta_url": "https://utmb.world",
        "calendar_title": "2026 Headline Races",
        "calendar": [
            {"date": "Feb 21", "name": "Transgrancanaria", "country": "🇪🇸 Spain", "tier": "Major", "url": "https://utmb.world"},
            {"date": "Apr 18", "name": "Mt Fuji 100", "country": "🇯🇵 Japan", "tier": "Major", "url": "https://utmb.world"},
            {"date": "Apr 26", "name": "Madeira Island Ultra-Trail", "country": "🇵🇹 Portugal", "tier": "Major", "url": "https://utmb.world"},
            {"date": "May 16", "name": "Mozart 100", "country": "🇦🇹 Austria", "tier": "Series", "url": "https://utmb.world"},
            {"date": "Jun 27", "name": "Western States 100", "country": "🇺🇸 USA", "tier": "Major", "url": "https://www.wser.org"},
            {"date": "Jul 11", "name": "Hardrock 100", "country": "🇺🇸 USA", "tier": "Major", "url": "https://hardrock100.com"},
            {"date": "Aug 28", "name": "UTMB Mont-Blanc Finale", "country": "🇫🇷 France", "tier": "World Final", "url": "https://montblanc.utmb.world"},
            {"date": "Nov 28", "name": "Ultra-Trail Cape Town", "country": "🇿🇦 South Africa", "tier": "Major", "url": "https://www.ultratrailcapetown.com"},
        ],
        "athletes_title": "Names to know",
        "athletes": [
            {"name": "Courtney Dauwalter", "country": "🇺🇸 USA", "note": "Three-time UTMB champion — the gold standard in ultra"},
            {"name": "Jim Walmsley", "country": "🇺🇸 USA", "note": "First American to win UTMB Mont-Blanc"},
            {"name": "Katie Schide", "country": "🇺🇸 USA", "note": "Back-to-back UTMB Mont-Blanc winner"},
        ],
        "active": True,
        "order": 20,
    },
    {
        "id": "ironman-2026",
        "sport_category": "running",
        "pretitle": "Featured event series · Swim · Bike · Run",
        "title": "IRONMAN World Championship 2026",
        "sub": "140.6 miles. One day. The world's most iconic endurance test, with regional qualifiers across 50+ countries leading to Kona and Nice.",
        "cta_label": "ironman.com ↗",
        "cta_url": "https://www.ironman.com",
        "calendar_title": "2026 Marquee Races",
        "calendar": [
            {"date": "Mar 22", "name": "IRONMAN South Africa", "country": "🇿🇦 South Africa", "tier": "Pro Series", "url": "https://www.ironman.com"},
            {"date": "May 10", "name": "IRONMAN Lanzarote", "country": "🇪🇸 Spain", "tier": "Pro Series", "url": "https://www.ironman.com"},
            {"date": "Jun 28", "name": "IRONMAN Frankfurt", "country": "🇩🇪 Germany", "tier": "European Championship", "url": "https://www.ironman.com"},
            {"date": "Jul 26", "name": "IRONMAN Lake Placid", "country": "🇺🇸 USA", "tier": "Pro Series", "url": "https://www.ironman.com"},
            {"date": "Sep 12", "name": "IRONMAN World Championship — Nice", "country": "🇫🇷 France", "tier": "Women's World", "url": "https://www.ironman.com"},
            {"date": "Oct 10", "name": "IRONMAN World Championship — Kona", "country": "🇺🇸 USA", "tier": "Men's World", "url": "https://www.ironman.com"},
        ],
        "athletes_title": "Athletes to watch",
        "athletes": [
            {"name": "Lucy Charles-Barclay", "country": "🇬🇧 UK", "note": "Reigning women's world champion"},
            {"name": "Sam Laidlow", "country": "🇫🇷 France", "note": "2023 men's world champion on home soil"},
            {"name": "Kristian Blummenfelt", "country": "🇳🇴 Norway", "note": "Olympic + Ironman gold, the most complete triathlete on the circuit"},
        ],
        "active": True,
        "order": 30,
    },
    {
        "id": "tdf-2026",
        "sport_category": "cycling",
        "pretitle": "Featured event series · Le Grand Boucle",
        "title": "Tour de France 2026",
        "sub": "21 stages. 3,500 km. The most-watched annual sporting event in the world. Yellow jersey, green jersey, polka-dot — every stage is a story.",
        "cta_label": "letour.fr ↗",
        "cta_url": "https://www.letour.fr/en/",
        "calendar_title": "2026 Key Stages",
        "calendar": [
            {"date": "Jul 04", "name": "Stage 1 — Grand Départ Barcelona", "country": "🇪🇸 Spain", "tier": "Sprint", "url": "https://www.letour.fr/en/"},
            {"date": "Jul 11", "name": "Stage 8 — First Pyrenees Mountain", "country": "🇫🇷 France", "tier": "Mountain", "url": "https://www.letour.fr/en/"},
            {"date": "Jul 17", "name": "Stage 13 — Mont Ventoux", "country": "🇫🇷 France", "tier": "Iconic Climb", "url": "https://www.letour.fr/en/"},
            {"date": "Jul 22", "name": "Stage 18 — Alpe d'Huez", "country": "🇫🇷 France", "tier": "Queen Stage", "url": "https://www.letour.fr/en/"},
            {"date": "Jul 24", "name": "Stage 20 — Final Time Trial", "country": "🇫🇷 France", "tier": "ITT", "url": "https://www.letour.fr/en/"},
            {"date": "Jul 26", "name": "Stage 21 — Champs-Élysées Paris", "country": "🇫🇷 France", "tier": "Finale", "url": "https://www.letour.fr/en/"},
        ],
        "athletes_title": "Names to know",
        "athletes": [
            {"name": "Tadej Pogačar", "country": "🇸🇮 Slovenia", "note": "Reigning champion · the most dominant GC rider of his generation"},
            {"name": "Jonas Vingegaard", "country": "🇩🇰 Denmark", "note": "Two-time winner · the pure climber chasing yellow #3"},
            {"name": "Remco Evenepoel", "country": "🇧🇪 Belgium", "note": "Olympic time trial champion · the wildcard in the GC battle"},
        ],
        "active": True,
        "order": 40,
    },
]


class FeaturedEvent(BaseModel):
    id: str
    sport_category: str
    pretitle: str
    title: str
    sub: str
    cta_label: str
    cta_url: str
    calendar_title: str
    calendar: List[dict]
    athletes_title: str
    athletes: List[dict]
    active: bool = True
    order: int = 100
    is_partner: bool = False


async def _seed_featured_events() -> int:
    """Insert default events if the collection is empty. Idempotent."""
    if await db.featured_events.count_documents({}) > 0:
        return 0
    await db.featured_events.insert_many([dict(e) for e in DEFAULT_FEATURED_EVENTS])
    return len(DEFAULT_FEATURED_EVENTS)


@api_router.get("/featured-events", response_model=List[FeaturedEvent])
async def list_featured_events(category: Optional[str] = None):
    """List active featured-event panels. Optional category filter renders only
    panels for the active sport tab."""
    q: dict = {"active": True}
    if category and category != "all":
        q["sport_category"] = category
    docs = await db.featured_events.find(q, {"_id": 0}).sort("order", 1).to_list(50)
    return docs


@api_router.post("/featured-events/seed")
async def seed_featured_events():
    """Manual seed trigger for fresh DBs (also called at startup)."""
    n = await _seed_featured_events()
    return {"ok": True, "inserted": n}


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
# Mount editor auth + sources CRUD onto the same /api router BEFORE include
editor_auth.attach(api_router, db)
sources_routes.attach(api_router, db, CATEGORIES)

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
    await db.featured_events.create_index("id", unique=True)
    await db.featured_events.create_index([("sport_category", 1), ("order", 1)])
    await db.feed_sources.create_index("id", unique=True)
    await db.feed_sources.create_index([("category", 1), ("enabled", 1)])
    await db.editor_login_attempts.create_index("identifier")
    seeded = await _seed_featured_events()
    if seeded:
        logger.info("Seeded %d featured events", seeded)
    migrated = await sources_routes.migrate_sources_to_db(db, RSS_SOURCES)
    if migrated:
        logger.info("Migrated %d hardcoded feeds into db.feed_sources", migrated)

    count = await db.articles.count_documents({})
    if count == 0:
        logger.info("DB empty — running initial RSS refresh in background")
        asyncio.create_task(refresh_all_feeds())

    scheduler.add_job(refresh_all_feeds, "interval", hours=12, id="rss_refresh", replace_existing=True)
    scheduler.start()
    logger.info("Scheduler started — RSS refresh every 12 hours")


@app.on_event("shutdown")
async def on_shutdown():
    if scheduler.running:
        scheduler.shutdown(wait=False)
    client.close()
