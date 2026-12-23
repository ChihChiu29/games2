#!/usr/bin/env python3
"""Publish a monthly gacha season manifest to Cloud Firestore (gachaSeasons/{seasonId}).

Usage (manual or monthly cron job):
  pip install firebase-admin
  export GOOGLE_APPLICATION_CREDENTIALS=/path/to/stepparty-service-account.json
  python3 publish_gacha_season.py ../gacha_seasons/2026-12/season.json

For future months hosted on GitHub Pages (no APK update required):
  Include "frame1Url" and "frame2Url" in each skin entry of season.json pointing
  to your public PNG URLs (e.g. https://<user>.github.io/stepparty-skins/2027-01/skin_1.png).
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(description="Publish StepParty monthly gacha season to Firestore")
    parser.add_argument("manifest", type=Path, help="Path to season.json")
    parser.add_argument("--dry-run", action="store_true", help="Validate manifest without writing to Firestore")
    args = parser.parse_args()

    data = json.loads(args.manifest.read_text(encoding="utf-8"))
    season_id = data["seasonId"]
    skins = data.get("skins", [])
    assert season_id and len(skins) > 0, "seasonId and non-empty skins[] are required"
    for sk in skins:
        assert sk.get("id") and sk.get("nameEn") and sk.get("nameZh"), f"Invalid skin entry: {sk}"
        assert sk.get("bundledDrawableKey") or (sk.get("frame1Url") and sk.get("frame2Url")), (
            f"Skin {sk['id']} must provide bundledDrawableKey or frame1Url+frame2Url"
        )

    souvenir_count = sum(1 for sk in skins if sk.get("souvenirPostcardUrl"))

    payload = {
        "seasonId": season_id,
        "themeIcon": data.get("themeIcon", "🎁"),
        "titleEn": data["titleEn"],
        "titleZh": data["titleZh"],
        "titleKo": data.get("titleKo", ""),
        "stepsPerDraw": int(data.get("stepsPerDraw", 10_000)),
        "pityThreshold": int(data.get("pityThreshold", 3)),
        "skins": skins,
        "updatedAt": int(time.time() * 1000),
    }

    if args.dry_run:
        print(f"[DRY RUN] Validated gachaSeasons/{season_id} ({len(skins)} skins, {souvenir_count} souvenir postcards)")
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return 0

    import os
    import firebase_admin
    from firebase_admin import credentials, firestore

    default_key = Path(__file__).resolve().parent.parent / "firebase" / "service-account.json"
    key_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or (str(default_key) if default_key.is_file() else None)
    if not firebase_admin._apps:
        if key_path:
            firebase_admin.initialize_app(credentials.Certificate(key_path))
        else:
            firebase_admin.initialize_app()
    db = firestore.client()
    db.collection("gachaSeasons").document(season_id).set(payload, merge=True)
    print(f"Published gachaSeasons/{season_id} ({len(skins)} skins) to Firestore!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
