"""Editor authentication — single shared account, env-stored credentials.

One shared editor account guards the Command Center. No user table, no
registration. Credentials live ONLY in backend/.env.

Endpoints (mounted at /api/editor):
  POST /login    {username, password} -> {ok, token, expires_at}
  POST /logout   -> {ok}
  GET  /me       -> {username} (requires token)

Brute-force protection: 5 failed attempts from one IP triggers a 15-min lockout.
Lockouts persist in db.editor_login_attempts (TTL-indexed).
"""
from __future__ import annotations

import hmac
import logging
import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

logger = logging.getLogger(__name__)

JWT_ALG = "HS256"
TOKEN_TTL_HOURS = 12
LOCKOUT_THRESHOLD = 5
LOCKOUT_MINUTES = 15


def _secret() -> str:
    s = os.environ.get("JWT_SECRET")
    if not s:
        raise RuntimeError("JWT_SECRET missing from environment")
    return s


def _editor_credentials() -> tuple[str, str]:
    u = os.environ.get("EDITOR_USERNAME")
    p = os.environ.get("EDITOR_PASSWORD")
    if not u or not p:
        raise RuntimeError("EDITOR_USERNAME / EDITOR_PASSWORD missing from environment")
    return u, p


def create_editor_token(username: str) -> tuple[str, datetime]:
    exp = datetime.now(timezone.utc) + timedelta(hours=TOKEN_TTL_HOURS)
    token = jwt.encode(
        {"sub": username, "exp": exp, "role": "editor"},
        _secret(),
        algorithm=JWT_ALG,
    )
    return token, exp


def _decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, _secret(), algorithms=[JWT_ALG])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(401, "Editor session expired") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(401, "Invalid editor token") from exc
    if payload.get("role") != "editor":
        raise HTTPException(401, "Insufficient privileges")
    return payload


def _extract_token(request: Request) -> Optional[str]:
    cookie = request.cookies.get("wsd_editor")
    if cookie:
        return cookie
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        return auth[7:]
    return None


async def require_editor(request: Request) -> dict:
    """FastAPI dependency: any /api/editor/* endpoint protected by this is editor-only."""
    token = _extract_token(request)
    if not token:
        raise HTTPException(401, "Editorial Staff sign-in required")
    return _decode_token(token)


# ---------------------------------------------------------------------------
# Login router
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/editor", tags=["editor-auth"])


class LoginPayload(BaseModel):
    username: str
    password: str


def attach(api_router: APIRouter, db) -> None:
    """Mount login/logout/me on the shared /api router so they sit under /api/editor."""

    async def _is_locked(identifier: str) -> Optional[datetime]:
        doc = await db.editor_login_attempts.find_one({"_id": identifier})
        if not doc:
            return None
        if doc.get("locked_until"):
            lu = doc["locked_until"]
            if isinstance(lu, str):
                lu = datetime.fromisoformat(lu)
            if lu > datetime.now(timezone.utc):
                return lu
        return None

    async def _bump_failure(identifier: str) -> None:
        doc = await db.editor_login_attempts.find_one({"_id": identifier}) or {"_id": identifier, "fails": 0}
        fails = doc.get("fails", 0) + 1
        update: dict = {"fails": fails, "last_at": datetime.now(timezone.utc).isoformat()}
        if fails >= LOCKOUT_THRESHOLD:
            update["locked_until"] = (datetime.now(timezone.utc) + timedelta(minutes=LOCKOUT_MINUTES)).isoformat()
        await db.editor_login_attempts.update_one({"_id": identifier}, {"$set": update}, upsert=True)

    async def _clear_failures(identifier: str) -> None:
        await db.editor_login_attempts.delete_one({"_id": identifier})

    @api_router.post("/editor/login")
    async def login(payload: LoginPayload, request: Request):
        ip = request.client.host if request.client else "unknown"
        identifier = f"{ip}:{payload.username.lower()}"

        locked_until = await _is_locked(identifier)
        if locked_until:
            mins = max(1, int((locked_until - datetime.now(timezone.utc)).total_seconds() // 60))
            raise HTTPException(429, f"Too many failed attempts. Try again in {mins} minutes.")

        expected_u, expected_p = _editor_credentials()
        ok_u = hmac.compare_digest(payload.username, expected_u)
        ok_p = hmac.compare_digest(payload.password, expected_p)
        if not (ok_u and ok_p):
            await _bump_failure(identifier)
            logger.warning("Editor login FAIL from %s for %r", ip, payload.username)
            raise HTTPException(401, "Invalid username or password")

        await _clear_failures(identifier)
        token, exp = create_editor_token(payload.username)
        logger.info("Editor login OK for %s from %s", payload.username, ip)
        return {"ok": True, "token": token, "expires_at": exp.isoformat()}

    @api_router.post("/editor/logout")
    async def logout(editor: dict = Depends(require_editor)):
        # Stateless JWT — client just forgets the token. Endpoint exists for symmetry.
        return {"ok": True}

    @api_router.get("/editor/me")
    async def me(editor: dict = Depends(require_editor)):
        return {"username": editor["sub"], "role": editor["role"], "exp": editor["exp"]}
