#!/usr/bin/env python3
"""Bundle React Native JS for PawParty v4 and publish an instant OTA update to stepparty/ota/v4/.

Usage:
  python3 stepparty/tools/publish_ota_bundle.py --version 4.1 --en "New feature!" --zh "新功能！"
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RN_DIR = ROOT / "src" / "rn"
ASSETS_BUNDLE = ROOT / "src" / "android" / "app" / "src" / "main" / "assets" / "index.android.bundle"
OTA_DIR = ROOT / "ota" / "v4"
RAW_BASE = "https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/ota/v4"


def push_firestore_ota_signal(
    version: str,
    min_native_code: int,
    changelog_en: str,
    changelog_zh: str,
    latest_native_code: int = 0,
    latest_native_name: str = "",
) -> None:
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore
    except ImportError:
        print("  (Skipping Firestore appConfig/ota push: firebase_admin not installed)")
        return

    default_key = ROOT / "firebase" / "service-account.json"
    key_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or (str(default_key) if default_key.is_file() else None)
    if not key_path:
        print("  (Skipping Firestore appConfig/ota push: no service-account.json found)")
        return

    if not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(key_path))
    db = firestore.client()
    payload = {
        "bundleVersion": version,
        "minNativeVersionCode": min_native_code,
        "changelogEn": changelog_en,
        "changelogZh": changelog_zh,
        "updatedAtMs": int(time.time() * 1000),
    }
    if latest_native_code > 0:
        payload["latestNativeVersionCode"] = latest_native_code
    if latest_native_name:
        payload["latestNativeVersionName"] = latest_native_name
    db.collection("appConfig").document("ota").set(payload, merge=True)
    print(f"  Pushed real-time Firestore signal appConfig/ota -> v{version}!")


def main() -> int:
    content_ver_file = ROOT / "CONTENT_VERSION"
    default_ver = (content_ver_file.read_text().strip() if content_ver_file.is_file() else (ROOT / "VERSION").read_text().strip())
    parser = argparse.ArgumentParser(description="Build & publish PawParty v4 OTA JS bundle")
    parser.add_argument("--version", default=default_ver, help="Content Patch OTA version (e.g. 1.11)")
    parser.add_argument("--min-native-code", type=int, default=74, help="Minimum Android App Shell versionCode required")
    parser.add_argument("--latest-native-code", type=int, default=0, help="Optional latest App Shell versionCode to signal")
    parser.add_argument("--latest-native-name", default="", help="Optional latest App Shell versionName to signal")
    parser.add_argument("--en", default="", help="English changelog")
    parser.add_argument("--zh", default="", help="Traditional Chinese changelog")
    parser.add_argument("--skip-firestore", action="store_true", help="Do not push real-time appConfig/ota signal")
    args = parser.parse_args()

    ASSETS_BUNDLE.parent.mkdir(parents=True, exist_ok=True)
    OTA_DIR.mkdir(parents=True, exist_ok=True)

    print("=== [1/3] Typechecking React Native TypeScript ===")
    subprocess.run(["npm", "run", "typecheck"], cwd=RN_DIR, check=True)

    print("=== [2/3] Bundling index.android.bundle ===")
    subprocess.run(["npm", "run", "bundle:android"], cwd=RN_DIR, check=True)

    ota_bundle = OTA_DIR / "index.android.bundle"
    shutil.copy2(ASSETS_BUNDLE, ota_bundle)
    data = ota_bundle.read_bytes()
    sha = hashlib.sha256(data).hexdigest()

    manifest = {
        "bundleVersion": args.version,
        "minNativeVersionCode": args.min_native_code,
        "bundleUrl": f"{RAW_BASE}/index.android.bundle",
        "sha256": sha,
        "sizeBytes": len(data),
        "changelogEn": args.en,
        "changelogZh": args.zh,
    }
    manifest_path = OTA_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"=== [3/3] Wrote OTA bundle ({len(data)} bytes) & manifest.json ===")
    print(f"  Version: {args.version}")
    print(f"  SHA-256: {sha}")
    if not args.skip_firestore:
        push_firestore_ota_signal(
            version=args.version,
            min_native_code=args.min_native_code,
            changelog_en=args.en,
            changelog_zh=args.zh,
            latest_native_code=args.latest_native_code,
            latest_native_name=args.latest_native_name,
        )
    print("  Push stepparty/ota/v4/ to GitHub main to deliver this update instantly with ZERO APK reinstall!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
