#!/usr/bin/env python3
"""Grant bonus Gacha pull tickets to a StepParty user by displayName or UID.

Reads `stepparty/firebase/service-account.json` (gitignored) and updates
`users/{uid}/gacha/state` with `bonusTickets += delta` (does not alter
their real lifetimeSteps or room step leaderboard!).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
import urllib.error
import urllib.parse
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
    parser = argparse.ArgumentParser(description="Grant bonus gacha tickets to a user")
    parser.add_argument("--name", help="Case-insensitive displayName to search")
    parser.add_argument("--uid", help="Explicit Firebase UID")
    parser.add_argument("--add", type=int, required=True, help="Number of bonus tickets to add")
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
    current_bonus = 0
    try:
        existing = fs_request("GET", doc_url, token)
        fields = existing.get("fields", {})
        current_bonus = int(fields.get("bonusTickets", {}).get("integerValue", "0"))
        spent = int(fields.get("spentTickets", {}).get("integerValue", "0"))
        peak = int(fields.get("peakLifetimeSteps", {}).get("integerValue", "0"))
        print(f"Current state: peakLifetimeSteps={peak}, spentTickets={spent}, bonusTickets={current_bonus}")
    except urllib.error.HTTPError as e:
        if e.code != 404:
            raise
        print("No existing gacha/state doc yet; will create one.")

    new_bonus = max(0, current_bonus + args.add)
    patch_url = f"{doc_url}?updateMask.fieldPaths=bonusTickets"
    fs_request(
        "PATCH",
        patch_url,
        token,
        {"fields": {"bonusTickets": {"integerValue": str(new_bonus)}}},
    )
    print(f"Updated users/{uid}/gacha/state: bonusTickets {current_bonus} -> {new_bonus} (+{args.add})")


if __name__ == "__main__":
    main()
