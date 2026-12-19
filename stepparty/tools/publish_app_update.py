#!/usr/bin/env python3
"""Publish StepParty Android update metadata to Firestore (appConfig/android).

Usage:
  python3 publish_app_update.py \
    --version-code 11 \
    --version-name 3.2 \
    --url https://github.com/ChihChiu29/games2/releases/download/stepparty-v3.2/stepparty_v3.2.apk \
    --changelog-en "Added in-app auto-updater" \
    --changelog-zh "新增 App 內自動更新功能"
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

import firebase_admin
from firebase_admin import credentials, firestore


def main() -> int:
    parser = argparse.ArgumentParser(description="Publish latest StepParty APK update metadata to Firestore")
    parser.add_argument("--version-code", type=int, required=True)
    parser.add_argument("--version-name", type=str, required=True)
    parser.add_argument("--url", type=str, required=True, help="HTTPS APK download URL (e.g. GitHub Release)")
    parser.add_argument("--changelog-en", type=str, default="")
    parser.add_argument("--changelog-zh", type=str, default="")
    args = parser.parse_args()

    if not args.url.startswith("https://"):
        print("Error: --url must start with https://", file=sys.stderr)
        return 1

    default_key = Path(__file__).resolve().parent.parent / "firebase" / "service-account.json"
    key_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or (str(default_key) if default_key.is_file() else None)
    if not firebase_admin._apps:
        if key_path:
            firebase_admin.initialize_app(credentials.Certificate(key_path))
        else:
            firebase_admin.initialize_app()

    db = firestore.client()
    payload = {
        "versionCode": args.version_code,
        "versionName": args.version_name,
        "downloadUrl": args.url,
        "changelogEn": args.changelog_en,
        "changelogZh": args.changelog_zh,
        "updatedAt": int(time.time() * 1000),
    }
    db.collection("appConfig").document("android").set(payload, merge=True)
    print(f"Published appConfig/android: v{args.version_name} (code {args.version_code}) -> {args.url}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
