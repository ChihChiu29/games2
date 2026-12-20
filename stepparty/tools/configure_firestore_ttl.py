#!/usr/bin/env python3
"""Configure native Cloud Firestore TTL policies on the `expireAt` field for StepParty.

Enables automatic background deletion (Spark Free Tier compatible, zero cron jobs) on:
  - postcards   (14d on rooms/{roomId}/postcards transit mail; 180d sliding on users/{uid}/postcards)
  - members     (180d sliding on rooms/{roomId}/members)
  - gacha       (180d sliding on users/{uid}/gacha)
  - stepYears   (180d sliding on users/{uid}/stepYears)
  - weekEntries (180d sliding on rooms/{roomId}/weekEntries)
  - users       (180d sliding on users)
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2 import service_account

COLLECTION_GROUPS = [
    "postcards",
    "members",
    "gacha",
    "stepYears",
    "weekEntries",
    "users",
]


def main() -> int:
    default_key = Path(__file__).resolve().parent.parent / "firebase" / "service-account.json"
    key_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or str(default_key)
    key_data = json.loads(Path(key_path).read_text(encoding="utf-8"))
    project_id = key_data["project_id"]

    creds = service_account.Credentials.from_service_account_file(
        key_path,
        scopes=["https://www.googleapis.com/auth/datastore", "https://www.googleapis.com/auth/cloud-platform"],
    )
    creds.refresh(Request())
    token = creds.token

    all_ok = True
    for cg in COLLECTION_GROUPS:
        url = (
            f"https://firestore.googleapis.com/v1/projects/{project_id}"
            f"/databases/(default)/collectionGroups/{cg}/fields/expireAt"
            f"?updateMask=ttlConfig"
        )
        body = json.dumps({"ttlConfig": {}}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            method="PATCH",
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                res = json.loads(resp.read().decode("utf-8"))
                state = res.get("metadata", {}).get("ttlConfig", {}).get("state") or res.get("name", "OK")
                print(f"[OK] {cg}.expireAt -> {state}")
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="replace")
            if e.code == 400 and "already" in err_body.lower():
                print(f"[OK] {cg}.expireAt -> already enabled")
            else:
                print(f"[ERR] {cg}.expireAt HTTP {e.code}: {err_body}")
                all_ok = False
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
