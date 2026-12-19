"""SQLite persistence layer for StepParty."""

from __future__ import annotations

import os
import sqlite3
from datetime import date
from pathlib import Path

from time_utils import retention_cutoff_date

DEFAULT_DB_PATH = Path(os.environ.get("STEPPARTY_DB", Path(__file__).parent / "data" / "stepparty.db"))
DEFAULT_AVATAR_DIR = Path(os.environ.get("STEPPARTY_AVATARS", Path(__file__).parent / "data" / "avatars"))

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    auth_token TEXT NOT NULL,
    display_name TEXT NOT NULL,
    avatar_type TEXT NOT NULL DEFAULT 'preset',
    avatar_id TEXT NOT NULL DEFAULT 'shiba',
    avatar_updated_at INTEGER NOT NULL DEFAULT 0,
    custom_messages TEXT NOT NULL DEFAULT '[]',
    room_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_room_id ON users(room_id);

CREATE TABLE IF NOT EXISTS daily_steps (
    user_id TEXT NOT NULL,
    step_date TEXT NOT NULL,
    steps INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, step_date),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_daily_steps_date ON daily_steps(step_date);
"""


def init_db(db_path: Path | str = DEFAULT_DB_PATH) -> Path:
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.executescript(SCHEMA_SQL)
        conn.commit()
    return path


def get_connection(db_path: Path | str = DEFAULT_DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def prune_old_steps(conn: sqlite3.Connection, ref_date: date | None = None) -> int:
    cutoff = retention_cutoff_date(ref_date).isoformat()
    cur = conn.execute("DELETE FROM daily_steps WHERE step_date < ?", (cutoff,))
    return cur.rowcount
