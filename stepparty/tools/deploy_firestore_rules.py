#!/usr/bin/env python3
"""Deploy stepparty/firebase/firestore.rules to Firebase using a Service Account JSON.

Usage:
  python3 deploy_firestore_rules.py
  # or specify custom credentials:
  GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json python3 deploy_firestore_rules.py
"""

from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2 import service_account

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_KEY = ROOT / "firebase" / "service-account.json"
DEFAULT_RULES = ROOT / "firebase" / "firestore.rules"
SCOPES = ["https://www.googleapis.com/auth/cloud-platform"]


def _api(method: str, url: str, token: str, payload: dict) -> dict:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method=method,
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    key_path = Path(os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", DEFAULT_KEY))
    rules_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_RULES
    if not key_path.is_file():
        print(f"Error: Service account key not found at {key_path}", file=sys.stderr)
        return 1

    key_data = json.loads(key_path.read_text(encoding="utf-8"))
    project_id = key_data["project_id"]
    rules_src = rules_path.read_text(encoding="utf-8")

    creds = service_account.Credentials.from_service_account_file(str(key_path), scopes=SCOPES)
    creds.refresh(Request())
    token = creds.token

    # 1. Create a new ruleset
    create_url = f"https://firebaserules.googleapis.com/v1/projects/{project_id}/rulesets"
    ruleset = _api(
        "POST",
        create_url,
        token,
        {
            "source": {
                "files": [
                    {
                        "name": "firestore.rules",
                        "content": rules_src,
                    }
                ]
            }
        },
    )
    ruleset_name = ruleset["name"]
    print(f"Created ruleset: {ruleset_name}")

    # 2. Update the cloud.firestore release to point to the new ruleset
    release_url = f"https://firebaserules.googleapis.com/v1/projects/{project_id}/releases/cloud.firestore"
    release = _api(
        "PATCH",
        release_url,
        token,
        {
            "release": {
                "name": f"projects/{project_id}/releases/cloud.firestore",
                "rulesetName": ruleset_name,
            }
        },
    )
    print(f"Published cloud.firestore release -> {release['rulesetName']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
