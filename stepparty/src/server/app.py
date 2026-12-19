"""StepParty FastAPI backend server."""

from __future__ import annotations

import io
import json
import os
import secrets
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Callable, Literal

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

from db import DEFAULT_AVATAR_DIR, DEFAULT_DB_PATH, get_connection, init_db, prune_old_steps
from time_utils import (
    RETENTION_DAYS,
    TW_TZ,
    next_reset_tw,
    now_tw,
    retention_cutoff_date,
    week_end_saturday,
    week_start_sunday,
)

VALID_PRESET_AVATARS = {
    "shiba",
    "cat",
    "bunny",
    "panda",
    "duck",
    "frog",
    "bear",
    "penguin",
}

MAX_CUSTOM_MESSAGES = 5
MAX_MESSAGE_LEN = 60
MAX_AVATAR_UPLOAD_BYTES = 2 * 1024 * 1024  # 2 MB raw upload, resized to 256x256 webp


USER_ID_PATTERN = r"^[A-Za-z0-9_.-]{4,64}$"


class RegisterRequest(BaseModel):
    user_id: str = Field(..., min_length=4, max_length=64, pattern=USER_ID_PATTERN)
    auth_token: str | None = Field(default=None, min_length=8, max_length=128)
    display_name: str = Field(..., min_length=1, max_length=32)
    avatar_type: Literal["preset", "custom"] = "preset"
    avatar_id: str = "shiba"
    custom_messages: list[str] = Field(default_factory=list)
    room_id: str | None = Field(default=None, max_length=32)


class UpdateProfileRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=32)
    avatar_type: Literal["preset", "custom"] | None = None
    avatar_id: str | None = None
    custom_messages: list[str] | None = None


class JoinRoomRequest(BaseModel):
    user_id: str = Field(..., min_length=4, max_length=64, pattern=USER_ID_PATTERN)
    room_id: str = Field(..., min_length=1, max_length=32)


class DailyStepEntry(BaseModel):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    steps: int = Field(..., ge=0, le=500_000)


class SyncStepsRequest(BaseModel):
    user_id: str = Field(..., min_length=4, max_length=64, pattern=USER_ID_PATTERN)
    entries: list[DailyStepEntry] = Field(..., max_length=800)


def _sanitize_messages(msgs: list[str]) -> list[str]:
    cleaned: list[str] = []
    for m in msgs[:MAX_CUSTOM_MESSAGES]:
        s = m.strip()
        if len(s) > MAX_MESSAGE_LEN:
            s = s[:MAX_MESSAGE_LEN]
        cleaned.append(s)
    return cleaned


def _normalize_room_id(room_id: str) -> str:
    norm = room_id.strip().upper()
    if not norm or len(norm) > 32:
        raise HTTPException(status_code=400, detail="room_id must be 1..32 characters")
    return norm


def _validate_preset(avatar_id: str) -> str:
    if avatar_id not in VALID_PRESET_AVATARS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid preset avatar_id '{avatar_id}'. Must be one of {sorted(VALID_PRESET_AVATARS)}",
        )
    return avatar_id


def _avatar_url(user_id: str, avatar_type: str, avatar_updated_at: int) -> str | None:
    if avatar_type == "custom":
        return f"/api/v1/avatars/{user_id}?v={avatar_updated_at}"
    return None


def _compute_competition_ranks(steps_by_user: dict[str, int]) -> dict[str, int]:
    """Assign 1-based competition ranks (1, 1, 3) by steps descending."""
    sorted_items = sorted(steps_by_user.items(), key=lambda kv: -kv[1])
    ranks: dict[str, int] = {}
    prev_steps: int | None = None
    current_rank = 0
    for idx, (uid, steps) in enumerate(sorted_items, start=1):
        if prev_steps is None or steps < prev_steps:
            current_rank = idx
            prev_steps = steps
        ranks[uid] = current_rank
    return ranks


def create_app(
    db_path: Path | str | None = None,
    avatar_dir: Path | str | None = None,
    clock: Callable[[], datetime] = now_tw,
) -> FastAPI:
    resolved_db = Path(db_path) if db_path is not None else DEFAULT_DB_PATH
    resolved_avatars = Path(avatar_dir) if avatar_dir is not None else DEFAULT_AVATAR_DIR
    init_db(resolved_db)
    resolved_avatars.mkdir(parents=True, exist_ok=True)

    app = FastAPI(title="StepParty Server", version="1.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def _require_auth(conn, user_id: str, x_auth_token: str | None) -> dict:
        row = conn.execute("SELECT * FROM users WHERE user_id = ?", (user_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="User not found")
        if not x_auth_token or not secrets.compare_digest(row["auth_token"], x_auth_token):
            raise HTTPException(status_code=403, detail="Invalid or missing X-Auth-Token")
        return dict(row)

    @app.get("/api/v1/health")
    def health():
        now = clock().astimezone(TW_TZ)
        ws = week_start_sunday(now.date())
        return {
            "status": "ok",
            "server_time_tw": now.isoformat(),
            "current_week_start": ws.isoformat(),
            "current_week_end": week_end_saturday(ws).isoformat(),
            "retention_days": RETENTION_DAYS,
        }

    @app.post("/api/v1/users/register")
    def register_user(req: RegisterRequest):
        if ".." in req.user_id:
            raise HTTPException(status_code=400, detail="Invalid user_id")
        now_iso = clock().astimezone(TW_TZ).isoformat()
        display_name = req.display_name.strip()
        if not display_name:
            raise HTTPException(status_code=400, detail="display_name cannot be blank")

        avatar_id = _validate_preset(req.avatar_id) if req.avatar_type == "preset" else req.avatar_id
        messages = _sanitize_messages(req.custom_messages)
        room_id = _normalize_room_id(req.room_id) if req.room_id else None

        with get_connection(resolved_db) as conn:
            existing = conn.execute("SELECT * FROM users WHERE user_id = ?", (req.user_id,)).fetchone()
            if existing is not None:
                if not req.auth_token or not secrets.compare_digest(existing["auth_token"], req.auth_token):
                    raise HTTPException(status_code=403, detail="User already exists and auth_token does not match")
                conn.execute(
                    """
                    UPDATE users
                    SET display_name = ?, avatar_type = ?, avatar_id = ?, custom_messages = ?,
                        room_id = COALESCE(?, room_id), updated_at = ?
                    WHERE user_id = ?
                    """,
                    (
                        display_name,
                        req.avatar_type,
                        avatar_id,
                        json.dumps(messages, ensure_ascii=False),
                        room_id,
                        now_iso,
                        req.user_id,
                    ),
                )
                conn.commit()
                updated = dict(conn.execute("SELECT * FROM users WHERE user_id = ?", (req.user_id,)).fetchone())
            else:
                token = req.auth_token or secrets.token_urlsafe(32)
                conn.execute(
                    """
                    INSERT INTO users (
                        user_id, auth_token, display_name, avatar_type, avatar_id,
                        avatar_updated_at, custom_messages, room_id, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                    """,
                    (
                        req.user_id,
                        token,
                        display_name,
                        req.avatar_type,
                        avatar_id,
                        json.dumps(messages, ensure_ascii=False),
                        room_id,
                        now_iso,
                        now_iso,
                    ),
                )
                conn.commit()
                updated = dict(conn.execute("SELECT * FROM users WHERE user_id = ?", (req.user_id,)).fetchone())

        return {
            "user_id": updated["user_id"],
            "auth_token": updated["auth_token"],
            "display_name": updated["display_name"],
            "avatar_type": updated["avatar_type"],
            "avatar_id": updated["avatar_id"],
            "avatar_url": _avatar_url(updated["user_id"], updated["avatar_type"], updated["avatar_updated_at"]),
            "custom_messages": json.loads(updated["custom_messages"]),
            "room_id": updated["room_id"],
        }

    @app.get("/api/v1/users/{user_id}")
    def get_user(user_id: str, x_auth_token: str | None = Header(default=None)):
        with get_connection(resolved_db) as conn:
            u = _require_auth(conn, user_id, x_auth_token)
        return {
            "user_id": u["user_id"],
            "display_name": u["display_name"],
            "avatar_type": u["avatar_type"],
            "avatar_id": u["avatar_id"],
            "avatar_url": _avatar_url(u["user_id"], u["avatar_type"], u["avatar_updated_at"]),
            "custom_messages": json.loads(u["custom_messages"]),
            "room_id": u["room_id"],
        }

    @app.put("/api/v1/users/{user_id}")
    def update_user(
        user_id: str,
        req: UpdateProfileRequest,
        x_auth_token: str | None = Header(default=None),
    ):
        now_iso = clock().astimezone(TW_TZ).isoformat()
        with get_connection(resolved_db) as conn:
            u = _require_auth(conn, user_id, x_auth_token)

            display_name = u["display_name"]
            if req.display_name is not None:
                dn = req.display_name.strip()
                if not dn:
                    raise HTTPException(status_code=400, detail="display_name cannot be blank")
                display_name = dn

            avatar_type = req.avatar_type or u["avatar_type"]
            avatar_id = req.avatar_id if req.avatar_id is not None else u["avatar_id"]
            if avatar_type == "preset":
                avatar_id = _validate_preset(avatar_id)

            custom_messages = (
                _sanitize_messages(req.custom_messages)
                if req.custom_messages is not None
                else json.loads(u["custom_messages"])
            )

            conn.execute(
                """
                UPDATE users
                SET display_name = ?, avatar_type = ?, avatar_id = ?, custom_messages = ?, updated_at = ?
                WHERE user_id = ?
                """,
                (
                    display_name,
                    avatar_type,
                    avatar_id,
                    json.dumps(custom_messages, ensure_ascii=False),
                    now_iso,
                    user_id,
                ),
            )
            conn.commit()
            updated = dict(conn.execute("SELECT * FROM users WHERE user_id = ?", (user_id,)).fetchone())

        return {
            "user_id": updated["user_id"],
            "display_name": updated["display_name"],
            "avatar_type": updated["avatar_type"],
            "avatar_id": updated["avatar_id"],
            "avatar_url": _avatar_url(updated["user_id"], updated["avatar_type"], updated["avatar_updated_at"]),
            "custom_messages": json.loads(updated["custom_messages"]),
            "room_id": updated["room_id"],
        }

    @app.post("/api/v1/users/{user_id}/avatar")
    async def upload_avatar(
        user_id: str,
        file: UploadFile = File(...),
        x_auth_token: str | None = Header(default=None),
    ):
        with get_connection(resolved_db) as conn:
            _require_auth(conn, user_id, x_auth_token)

        raw = await file.read()
        if not raw or len(raw) > MAX_AVATAR_UPLOAD_BYTES:
            raise HTTPException(status_code=400, detail="Avatar file must be between 1 byte and 2 MB")

        try:
            img = Image.open(io.BytesIO(raw))
            img = ImageOps.exif_transpose(img).convert("RGBA")
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid image file: {exc}") from exc

        # Center-crop to 1:1 if not already square, then resize to 256x256
        w, h = img.size
        if w != h:
            side = min(w, h)
            left = (w - side) // 2
            top = (h - side) // 2
            img = img.crop((left, top, left + side, top + side))
        img = img.resize((256, 256), Image.Resampling.LANCZOS)

        safe_id = Path(user_id).name
        if safe_id != user_id or ".." in safe_id:
            raise HTTPException(status_code=400, detail="Invalid user_id")
        out_path = resolved_avatars / f"{safe_id}.png"
        img.save(out_path, format="PNG", optimize=True)

        ts = int(time.time() * 1000)
        now_iso = clock().astimezone(TW_TZ).isoformat()
        with get_connection(resolved_db) as conn:
            conn.execute(
                """
                UPDATE users
                SET avatar_type = 'custom', avatar_id = 'custom', avatar_updated_at = ?, updated_at = ?
                WHERE user_id = ?
                """,
                (ts, now_iso, user_id),
            )
            conn.commit()

        return {
            "user_id": user_id,
            "avatar_type": "custom",
            "avatar_url": f"/api/v1/avatars/{user_id}?v={ts}",
            "avatar_updated_at": ts,
        }

    @app.get("/api/v1/avatars/{user_id}")
    def get_avatar(user_id: str):
        # Prevent path traversal
        safe_id = Path(user_id).name
        if safe_id != user_id or ".." in safe_id:
            raise HTTPException(status_code=400, detail="Invalid user_id")
        avatar_path = resolved_avatars / f"{safe_id}.png"
        if not avatar_path.is_file():
            raise HTTPException(status_code=404, detail="Avatar not found")
        return FileResponse(avatar_path, media_type="image/png")

    @app.post("/api/v1/rooms/join")
    def join_room(req: JoinRoomRequest, x_auth_token: str | None = Header(default=None)):
        room_id = _normalize_room_id(req.room_id)
        now_iso = clock().astimezone(TW_TZ).isoformat()
        with get_connection(resolved_db) as conn:
            _require_auth(conn, req.user_id, x_auth_token)
            conn.execute(
                "UPDATE users SET room_id = ?, updated_at = ? WHERE user_id = ?",
                (room_id, now_iso, req.user_id),
            )
            conn.commit()
            count = conn.execute("SELECT COUNT(*) FROM users WHERE room_id = ?", (room_id,)).fetchone()[0]
        return {"user_id": req.user_id, "room_id": room_id, "member_count": count}

    @app.post("/api/v1/steps")
    def sync_steps(req: SyncStepsRequest, x_auth_token: str | None = Header(default=None)):
        now = clock().astimezone(TW_TZ)
        today = now.date()
        cutoff = retention_cutoff_date(today)
        max_future = today + timedelta(days=1)
        now_iso = now.isoformat()

        accepted = 0
        skipped = 0
        with get_connection(resolved_db) as conn:
            _require_auth(conn, req.user_id, x_auth_token)
            for entry in req.entries:
                try:
                    d = date.fromisoformat(entry.date)
                except ValueError:
                    skipped += 1
                    continue
                if d < cutoff or d > max_future:
                    skipped += 1
                    continue
                conn.execute(
                    """
                    INSERT INTO daily_steps (user_id, step_date, steps, updated_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(user_id, step_date) DO UPDATE SET
                        steps = MAX(daily_steps.steps, excluded.steps),
                        updated_at = excluded.updated_at
                    """,
                    (req.user_id, d.isoformat(), entry.steps, now_iso),
                )
                accepted += 1
            pruned = prune_old_steps(conn, today)
            conn.commit()

        return {
            "user_id": req.user_id,
            "accepted": accepted,
            "skipped": skipped,
            "pruned": pruned,
            "server_time_tw": now_iso,
        }

    @app.get("/api/v1/rooms/{room_id}/current")
    def get_room_current(room_id: str):
        norm_room = _normalize_room_id(room_id)
        now = clock().astimezone(TW_TZ)
        today = now.date()
        ws = week_start_sunday(today)
        we = week_end_saturday(ws)
        reset_dt = next_reset_tw(now)

        with get_connection(resolved_db) as conn:
            members = conn.execute(
                "SELECT * FROM users WHERE room_id = ?",
                (norm_room,),
            ).fetchall()

            if not members:
                return {
                    "room_id": norm_room,
                    "week_start": ws.isoformat(),
                    "week_end": we.isoformat(),
                    "server_time_tw": now.isoformat(),
                    "next_reset_tw": reset_dt.isoformat(),
                    "next_reset_epoch_ms": int(reset_dt.timestamp() * 1000),
                    "players": [],
                }

            member_ids = [m["user_id"] for m in members]
            placeholders = ",".join("?" for _ in member_ids)
            rows = conn.execute(
                f"""
                SELECT user_id,
                       SUM(steps) AS weekly_steps,
                       SUM(CASE WHEN step_date = ? THEN steps ELSE 0 END) AS today_steps
                FROM daily_steps
                WHERE user_id IN ({placeholders})
                  AND step_date >= ? AND step_date <= ?
                GROUP BY user_id
                """,
                [today.isoformat(), *member_ids, ws.isoformat(), we.isoformat()],
            ).fetchall()

            weekly_map = {m["user_id"]: 0 for m in members}
            today_map = {m["user_id"]: 0 for m in members}
            for r in rows:
                weekly_map[r["user_id"]] = int(r["weekly_steps"] or 0)
                today_map[r["user_id"]] = int(r["today_steps"] or 0)

            ranks = _compute_competition_ranks(weekly_map)
            total_players = len(members)

            players = []
            for m in members:
                uid = m["user_id"]
                msgs = [s for s in json.loads(m["custom_messages"]) if s.strip()]
                players.append(
                    {
                        "user_id": uid,
                        "display_name": m["display_name"],
                        "avatar_type": m["avatar_type"],
                        "avatar_id": m["avatar_id"],
                        "avatar_url": _avatar_url(uid, m["avatar_type"], m["avatar_updated_at"]),
                        "custom_messages": msgs,
                        "weekly_steps": weekly_map[uid],
                        "today_steps": today_map[uid],
                        "rank": ranks[uid],
                        "total_players": total_players,
                    }
                )

            # Play mode requires players sorted alphabetically by display name
            players.sort(key=lambda p: (p["display_name"].casefold(), p["user_id"]))

        return {
            "room_id": norm_room,
            "week_start": ws.isoformat(),
            "week_end": we.isoformat(),
            "server_time_tw": now.isoformat(),
            "next_reset_tw": reset_dt.isoformat(),
            "next_reset_epoch_ms": int(reset_dt.timestamp() * 1000),
            "players": players,
        }

    @app.get("/api/v1/rooms/{room_id}/history")
    def get_room_history(
        room_id: str,
        weeks: int = Query(default=104, ge=1, le=105),
        include_current: bool = Query(default=False),
    ):
        norm_room = _normalize_room_id(room_id)
        now = clock().astimezone(TW_TZ)
        today = now.date()
        current_ws = week_start_sunday(today)
        cutoff = retention_cutoff_date(today)

        with get_connection(resolved_db) as conn:
            members = conn.execute("SELECT * FROM users WHERE room_id = ?", (norm_room,)).fetchall()
            if not members:
                return {"room_id": norm_room, "weeks": []}

            member_map = {m["user_id"]: dict(m) for m in members}
            member_ids = list(member_map.keys())
            placeholders = ",".join("?" for _ in member_ids)

            rows = conn.execute(
                f"""
                SELECT user_id, step_date, steps
                FROM daily_steps
                WHERE user_id IN ({placeholders})
                  AND step_date >= ?
                """,
                [*member_ids, cutoff.isoformat()],
            ).fetchall()

        # Group daily steps by Taiwan week_start (Sunday)
        week_totals: dict[date, dict[str, int]] = {}
        for r in rows:
            d = date.fromisoformat(r["step_date"])
            ws = week_start_sunday(d)
            if not include_current and ws >= current_ws:
                continue
            bucket = week_totals.setdefault(ws, {uid: 0 for uid in member_ids})
            bucket[r["user_id"]] += int(r["steps"] or 0)

        sorted_weeks = sorted(week_totals.keys(), reverse=True)[:weeks]
        history_weeks = []
        for ws in sorted_weeks:
            totals = week_totals[ws]
            ranks = _compute_competition_ranks(totals)
            entries = []
            for uid, steps in totals.items():
                m = member_map[uid]
                entries.append(
                    {
                        "user_id": uid,
                        "display_name": m["display_name"],
                        "avatar_type": m["avatar_type"],
                        "avatar_id": m["avatar_id"],
                        "avatar_url": _avatar_url(uid, m["avatar_type"], m["avatar_updated_at"]),
                        "weekly_steps": steps,
                        "rank": ranks[uid],
                    }
                )
            entries.sort(key=lambda e: (e["rank"], e["display_name"].casefold(), e["user_id"]))
            history_weeks.append(
                {
                    "week_start": ws.isoformat(),
                    "week_end": week_end_saturday(ws).isoformat(),
                    "is_current_week": ws == current_ws,
                    "rankings": entries,
                }
            )

        return {"room_id": norm_room, "weeks": history_weeks}

    @app.get("/api/v1/users/{user_id}/daily-history")
    def get_user_daily_history(
        user_id: str,
        days: int = Query(default=30, ge=1, le=RETENTION_DAYS),
        x_auth_token: str | None = Header(default=None),
    ):
        now = clock().astimezone(TW_TZ)
        today = now.date()
        start_date = max(retention_cutoff_date(today), today - timedelta(days=days - 1))

        with get_connection(resolved_db) as conn:
            # Self-only: must supply matching user's X-Auth-Token
            _require_auth(conn, user_id, x_auth_token)
            rows = conn.execute(
                """
                SELECT step_date, steps
                FROM daily_steps
                WHERE user_id = ? AND step_date >= ? AND step_date <= ?
                ORDER BY step_date ASC
                """,
                (user_id, start_date.isoformat(), today.isoformat()),
            ).fetchall()

        step_map = {r["step_date"]: int(r["steps"] or 0) for r in rows}
        series = []
        cur = start_date
        total_steps = 0
        max_steps = 0
        max_date: str | None = None
        while cur <= today:
            ds = cur.isoformat()
            s = step_map.get(ds, 0)
            series.append({"date": ds, "steps": s})
            total_steps += s
            if s > max_steps:
                max_steps = s
                max_date = ds
            cur += timedelta(days=1)

        avg_steps = round(total_steps / len(series)) if series else 0
        return {
            "user_id": user_id,
            "start_date": start_date.isoformat(),
            "end_date": today.isoformat(),
            "days": len(series),
            "total_steps": total_steps,
            "avg_steps": avg_steps,
            "max_steps": max_steps,
            "max_date": max_date,
            "entries": series,
        }

    return app


app = create_app()
