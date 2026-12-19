#!/usr/bin/env python3
"""Set or clear a per-user promotional `stepsPerDrawOverride` on Firestore `users/{uid}/gacha/state`.

Examples:
  # Give Cato a 2,500 steps/pull promo rate:
  python3 stepparty/tools/set_user_promo.py --name cato --steps-per-draw 2500

  # Clear Cato's override (revert to global season stepsPerDraw):
  python3 stepparty/tools/set_user_promo.py --name cato --clear
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
import urllib.error
import urllib.request

from google.auth.transport.requests import Request
from google.oauth2 import service_account

ROOT = Path(__file__).resolve().parent.parent
SA_PATH = ROOT / "firebase" / "service-account.json"
PROJECT_ID = "stepparty-30207"
BASE = f"https://firestore.googleapis.com/v1/projects/{PROJECT_ID}/databases/(default)/documents"


def get_token() -> str:
    creds = service_account.Credentials.from_service_account_file(
        str(SA_PATH),
        scopes=["https://www.googleapis.com/auth/datastore"],
    )
    creds.refresh(Request())
    return creds.token


def fs_request(method: str, url: str, token: str, payload: dict | None = None) -> dict:
    headers = {"Authorization": f"Bearer {token}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode("utf-8"))


def find_uid_by_name(token: str, display_name: str) -> list[tuple[str, str, str]]:
    res = fs_request(
        "POST",
        f"{BASE}:runQuery",
        token,
        {
            "structuredQuery": {
                "from": [{"collectionId": "members", "allDescendants": True}],
                "limit": 200,
            }
        },
    )
    matches: list[tuple[str, str, str]] = []
    seen: set[str] = set()
    target = display_name.strip().lower()
    for row in res:
        doc = row.get("document")
        if not doc:
            continue
        rel = doc["name"].split("/documents/")[-1]
        parts = rel.split("/")
        if len(parts) < 4:
            continue
        room_id, uid = parts[1], parts[3]
        dn = doc.get("fields", {}).get("displayName", {}).get("stringValue", "")
        if dn.strip().lower() == target and uid not in seen:
            seen.add(uid)
            matches.append((uid, dn, room_id))
    return matches


def main() -> None:
    parser = argparse.ArgumentParser(description="Set or clear per-user stepsPerDrawOverride")
    parser.add_argument("--name", help="Case-insensitive displayName")
    parser.add_argument("--uid", help="Explicit Firebase UID")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--steps-per-draw", type=int, help="Promotional steps per Gacha pull (e.g. 5000)")
    group.add_argument("--clear", action="store_true", help="Remove override and use global season rate")
    args = parser.parse_args()

    token = get_token()
    uid = args.uid
    if not uid:
        if not args.name:
            sys.exit("Specify --name or --uid")
        matches = find_uid_by_name(token, args.name)
        if not matches:
            sys.exit(f"No user found with displayName={args.name!r}")
        if len(matches) > 1:
            sys.exit(f"Multiple users matched {args.name!r}: {matches}; pass --uid")
        uid, dn, room_id = matches[0]
        print(f"Found user {dn!r} (uid={uid}, room={room_id})")

    doc_url = f"{BASE}/users/{uid}/gacha/state"
    patch_url = f"{doc_url}?updateMask.fieldPaths=stepsPerDrawOverride"
    if args.clear:
        fs_request("PATCH", patch_url, token, {"fields": {}})
        print(f"Cleared stepsPerDrawOverride for users/{uid}/gacha/state")
    else:
        if args.steps_per_draw < 100:
            sys.exit("--steps-per-draw must be >= 100")
        fs_request(
            "PATCH",
            patch_url,
            token,
            {"fields": {"stepsPerDrawOverride": {"integerValue": str(args.steps_per_draw)}}},
        )
        print(f"Set users/{uid}/gacha/state stepsPerDrawOverride = {args.steps_per_draw}")


if __name__ == "__main__":
    main()
