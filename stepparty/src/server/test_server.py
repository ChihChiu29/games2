"""Comprehensive pytest suite for StepParty backend server."""

from __future__ import annotations

import io
from datetime import datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app import create_app
from time_utils import TW_TZ, next_reset_tw, week_end_saturday, week_start_sunday


def _make_client(tmp_path: Path, fixed_now: datetime):
    app = create_app(
        db_path=tmp_path / "test.db",
        avatar_dir=tmp_path / "avatars",
        clock=lambda: fixed_now,
    )
    return TestClient(app)


def test_taiwan_sunday_midnight_week_boundaries():
    # Saturday 2026-12-19 23:59:59 TW -> still in week starting Sunday 2026-12-13
    sat_late = datetime(2026, 12, 19, 23, 59, 59, tzinfo=TW_TZ)
    assert week_start_sunday(sat_late.date()).isoformat() == "2026-12-13"
    assert week_end_saturday(week_start_sunday(sat_late.date())).isoformat() == "2026-12-19"
    assert next_reset_tw(sat_late) == datetime(2026, 12, 20, 0, 0, 0, tzinfo=TW_TZ)

    # Sunday 2026-12-20 00:00:00 TW -> new week starting Sunday 2026-12-20
    sun_midnight = datetime(2026, 12, 20, 0, 0, 0, tzinfo=TW_TZ)
    assert week_start_sunday(sun_midnight.date()).isoformat() == "2026-12-20"
    assert week_end_saturday(week_start_sunday(sun_midnight.date())).isoformat() == "2026-12-26"
    assert next_reset_tw(sun_midnight) == datetime(2026, 12, 27, 0, 0, 0, tzinfo=TW_TZ)


def test_full_room_play_alphabetical_sorting_and_ranking(tmp_path: Path):
    # Wednesday 2026-12-16 14:00 TW (week: Sun 2026-12-13 .. Sat 2026-12-19)
    now = datetime(2026, 12, 16, 14, 0, 0, tzinfo=TW_TZ)
    client = _make_client(tmp_path, now)

    r_z = client.post(
        "/api/v1/users/register",
        json={
            "user_id": "device-zoe",
            "display_name": "Zoe",
            "avatar_type": "preset",
            "avatar_id": "shiba",
            "custom_messages": ["Go!", "Walk every day!", "", "Drink water", "Yay", "Ignored6th"],
            "room_id": "family2026",
        },
    )
    assert r_z.status_code == 200
    tok_z = r_z.json()["auth_token"]
    assert len(r_z.json()["custom_messages"]) == 5

    r_a = client.post(
        "/api/v1/users/register",
        json={
            "user_id": "device-alice",
            "display_name": "alice",
            "avatar_type": "preset",
            "avatar_id": "cat",
            "custom_messages": ["Meow~"],
            "room_id": "FAMILY2026",
        },
    )
    assert r_a.status_code == 200
    tok_a = r_a.json()["auth_token"]

    r_b = client.post(
        "/api/v1/users/register",
        json={
            "user_id": "device-bob",
            "display_name": "Bob",
            "avatar_type": "preset",
            "avatar_id": "penguin",
            "room_id": "FAMILY2026",
        },
    )
    assert r_b.status_code == 200
    tok_b = r_b.json()["auth_token"]

    # Sync steps: Zoe = 15000 (rank 1), Alice = 8000 (rank 2), Bob = 8000 (tied rank 2)
    # Also include last week's steps (2026-12-12 Saturday) which should NOT count in current week
    assert client.post(
        "/api/v1/steps",
        headers={"X-Auth-Token": tok_z},
        json={
            "user_id": "device-zoe",
            "entries": [
                {"date": "2026-12-12", "steps": 9999},  # last week
                {"date": "2026-12-13", "steps": 5000},
                {"date": "2026-12-16", "steps": 10000},
            ],
        },
    ).status_code == 200

    assert client.post(
        "/api/v1/steps",
        headers={"X-Auth-Token": tok_a},
        json={"user_id": "device-alice", "entries": [{"date": "2026-12-15", "steps": 8000}]},
    ).status_code == 200

    assert client.post(
        "/api/v1/steps",
        headers={"X-Auth-Token": tok_b},
        json={"user_id": "device-bob", "entries": [{"date": "2026-12-16", "steps": 8000}]},
    ).status_code == 200

    cur = client.get("/api/v1/rooms/family2026/current")
    assert cur.status_code == 200
    data = cur.json()
    assert data["week_start"] == "2026-12-13"
    assert data["week_end"] == "2026-12-19"
    players = data["players"]
    # Alphabetical order (case-insensitive): alice, Bob, Zoe
    assert [p["display_name"] for p in players] == ["alice", "Bob", "Zoe"]
    assert [p["weekly_steps"] for p in players] == [8000, 8000, 15000]
    assert [p["rank"] for p in players] == [2, 2, 1]
    # Blank custom messages stripped in room response
    assert players[2]["custom_messages"] == ["Go!", "Walk every day!", "Drink water", "Yay"]

    # Past week history should include week 2026-12-06..2026-12-12 with Zoe=9999
    hist = client.get("/api/v1/rooms/family2026/history")
    assert hist.status_code == 200
    weeks = hist.json()["weeks"]
    assert len(weeks) == 1
    assert weeks[0]["week_start"] == "2026-12-06"
    assert weeks[0]["week_end"] == "2026-12-12"
    assert weeks[0]["rankings"][0]["display_name"] == "Zoe"
    assert weeks[0]["rankings"][0]["weekly_steps"] == 9999
    assert weeks[0]["rankings"][0]["rank"] == 1


def test_self_only_daily_history_and_two_year_retention(tmp_path: Path):
    now = datetime(2026, 12, 16, 12, 0, 0, tzinfo=TW_TZ)
    client = _make_client(tmp_path, now)

    r1 = client.post(
        "/api/v1/users/register",
        json={"user_id": "user-1", "display_name": "One"},
    )
    tok1 = r1.json()["auth_token"]
    r2 = client.post(
        "/api/v1/users/register",
        json={"user_id": "user-2", "display_name": "Two"},
    )
    tok2 = r2.json()["auth_token"]

    old_date = (now.date() - timedelta(days=735)).isoformat()
    valid_old = (now.date() - timedelta(days=729)).isoformat()
    today = now.date().isoformat()

    resp = client.post(
        "/api/v1/steps",
        headers={"X-Auth-Token": tok1},
        json={
            "user_id": "user-1",
            "entries": [
                {"date": old_date, "steps": 1234},
                {"date": valid_old, "steps": 4321},
                {"date": today, "steps": 6789},
            ],
        },
    )
    assert resp.status_code == 200
    assert resp.json()["accepted"] == 2
    assert resp.json()["skipped"] == 1

    # Other user cannot read user-1's daily history
    forbidden = client.get("/api/v1/users/user-1/daily-history?days=730", headers={"X-Auth-Token": tok2})
    assert forbidden.status_code == 403

    # Self can read full 730-day history
    ok = client.get("/api/v1/users/user-1/daily-history?days=730", headers={"X-Auth-Token": tok1})
    assert ok.status_code == 200
    body = ok.json()
    assert body["days"] == 730
    assert body["total_steps"] == 4321 + 6789
    assert body["max_steps"] == 6789
    assert body["max_date"] == today


def test_custom_avatar_upload_and_profile_update(tmp_path: Path):
    now = datetime(2026, 12, 16, 12, 0, 0, tzinfo=TW_TZ)
    client = _make_client(tmp_path, now)

    r = client.post(
        "/api/v1/users/register",
        json={"user_id": "user-avatar", "display_name": "Momo"},
    )
    tok = r.json()["auth_token"]

    # Create a non-square image; server should square-crop & resize to 256x256
    buf = io.BytesIO()
    Image.new("RGB", (400, 200), color=(255, 120, 180)).save(buf, format="PNG")
    buf.seek(0)

    up = client.post(
        "/api/v1/users/user-avatar/avatar",
        headers={"X-Auth-Token": tok},
        files={"file": ("photo.png", buf.getvalue(), "image/png")},
    )
    assert up.status_code == 200
    avatar_url = up.json()["avatar_url"]
    assert avatar_url.startswith("/api/v1/avatars/user-avatar")

    fetched = client.get(avatar_url)
    assert fetched.status_code == 200
    img = Image.open(io.BytesIO(fetched.content))
    assert img.size == (256, 256)

    # Update profile name & messages
    upd = client.put(
        "/api/v1/users/user-avatar",
        headers={"X-Auth-Token": tok},
        json={"display_name": "MomoChan", "custom_messages": ["Hello!", "Run!"]},
    )
    assert upd.status_code == 200
    assert upd.json()["display_name"] == "MomoChan"
    assert upd.json()["custom_messages"] == ["Hello!", "Run!"]


def test_steps_monotonic_max_and_userid_validation(tmp_path: Path):
    now = datetime(2026, 12, 16, 12, 0, 0, tzinfo=TW_TZ)
    client = _make_client(tmp_path, now)

    # Reject invalid user_id characters / path traversal
    bad1 = client.post("/api/v1/users/register", json={"user_id": "bad/id", "display_name": "X"})
    assert bad1.status_code == 422
    bad2 = client.post("/api/v1/users/register", json={"user_id": "user..1", "display_name": "X"})
    assert bad2.status_code == 400

    r = client.post("/api/v1/users/register", json={"user_id": "user-mono", "display_name": "Mono", "room_id": "R1"})
    assert r.status_code == 200
    tok = r.json()["auth_token"]

    today = now.date().isoformat()
    assert client.post(
        "/api/v1/steps",
        headers={"X-Auth-Token": tok},
        json={"user_id": "user-mono", "entries": [{"date": today, "steps": 5432}]},
    ).status_code == 200

    # Subsequent accidental 0 or lower sync must NOT wipe out recorded steps
    assert client.post(
        "/api/v1/steps",
        headers={"X-Auth-Token": tok},
        json={"user_id": "user-mono", "entries": [{"date": today, "steps": 0}]},
    ).status_code == 200

    cur = client.get("/api/v1/rooms/R1/current").json()
    assert cur["players"][0]["weekly_steps"] == 5432

    # Higher value still updates properly
    assert client.post(
        "/api/v1/steps",
        headers={"X-Auth-Token": tok},
        json={"user_id": "user-mono", "entries": [{"date": today, "steps": 6000}]},
    ).status_code == 200
    cur2 = client.get("/api/v1/rooms/R1/current").json()
    assert cur2["players"][0]["weekly_steps"] == 6000
