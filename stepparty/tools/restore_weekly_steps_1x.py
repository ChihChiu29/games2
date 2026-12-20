#!/usr/bin/env python3
"""One-time migration: restore every existing player's current week to exact 1.0x raw steps.

Computes each member's true raw weekly steps from `users/{uid}/stepYears/{yr}` for the
current Taiwan week (`Asia/Taipei`, Sunday..Saturday), then sets:
  - `rooms/{roomId}/members/{uid}`: `weeklySteps = rawTotal`, `rawWeeklySteps = rawTotal`
  - `rooms/{roomId}/weekEntries/{weekStart}_{uid}`: `weeklySteps = rawTotal`

So all pre-v3.38 steps are 1.0x and the incremental pet multiplier only kicks in for future steps.
"""

from __future__ import annotations

import argparse
import datetime
import os
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

import firebase_admin
from firebase_admin import credentials, firestore


def current_tw_week_dates() -> tuple[str, list[str]]:
    tw_today = datetime.datetime.now(ZoneInfo("Asia/Taipei")).date()
    # Sunday = 0 .. Saturday = 6 (Python weekday(): Mon=0..Sun=6 -> (weekday + 1) % 7)
    days_since_sun = (tw_today.weekday() + 1) % 7
    ws = tw_today - datetime.timedelta(days=days_since_sun)
    dates = [(ws + datetime.timedelta(days=i)).isoformat() for i in range(7)]
    return ws.isoformat(), dates


def main() -> int:
    parser = argparse.ArgumentParser(description="Restore current-week steps for all players to 1.0x raw")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    default_key = Path(__file__).resolve().parent.parent / "firebase" / "service-account.json"
    key_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or (str(default_key) if default_key.is_file() else None)
    if not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(key_path) if key_path else None)

    db = firestore.client()
    ws_str, week_dates = current_tw_week_dates()
    years_needed = sorted({d[:4] for d in week_dates})
    print(f"Current Taiwan weekStart: {ws_str} (dates {week_dates[0]} .. {week_dates[-1]})")

    updated = 0
    for room_ref in db.collection("rooms").list_documents():
        room_id = room_ref.id
        for mem_doc in room_ref.collection("members").stream():
            uid = mem_doc.id
            mdata = mem_doc.to_dict() or {}
            name = mdata.get("displayName", uid)
            old_ws = mdata.get("weekStart", "")
            old_weekly = int(mdata.get("weeklySteps", 0) or 0)

            # Sum exact raw steps for current Taiwan week from users/{uid}/stepYears/{yr}
            raw_total = 0
            for yr in years_needed:
                ysnap = db.collection("users").document(uid).collection("stepYears").document(yr).get()
                if ysnap.exists:
                    days_map = (ysnap.to_dict() or {}).get("days") or {}
                    for d in week_dates:
                        raw_total += max(0, int(days_map.get(d, 0) or 0))

            print(
                f"  room={room_id} user={name} ({uid[:8]}): "
                f"weekStart={old_ws} oldWeekly={old_weekly} -> raw1x={raw_total}"
            )
            if not args.dry_run:
                mem_doc.reference.set(
                    {
                        "weekStart": ws_str,
                        "weeklySteps": raw_total,
                        "rawWeeklySteps": raw_total,
                    },
                    merge=True,
                )
                entry_id = f"{ws_str}_{uid}"
                entry_ref = room_ref.collection("weekEntries").document(entry_id)
                if entry_ref.get().exists or raw_total > 0:
                    entry_ref.set({"weeklySteps": raw_total}, merge=True)
            updated += 1

    print(f"Done ({'DRY RUN' if args.dry_run else 'APPLIED'}) — processed {updated} room member(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
