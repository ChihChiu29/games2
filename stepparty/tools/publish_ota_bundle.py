#!/usr/bin/env python3
"""Bundle React Native JS for PawParty v4 and publish an instant OTA update to stepparty/ota/v4/.

Usage:
  python3 stepparty/tools/publish_ota_bundle.py --version 4.1 --en "New feature!" --zh "新功能！"
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RN_DIR = ROOT / "src" / "rn"
ASSETS_BUNDLE = ROOT / "src" / "android" / "app" / "src" / "main" / "assets" / "index.android.bundle"
OTA_DIR = ROOT / "ota" / "v4"
RAW_BASE = "https://raw.githubusercontent.com/ChihChiu29/games2/main/stepparty/ota/v4"


def main() -> int:
    parser = argparse.ArgumentParser(description="Build & publish PawParty v4 OTA JS bundle")
    parser.add_argument("--version", default=(ROOT / "VERSION").read_text().strip(), help="JS bundle version (e.g. 4.1)")
    parser.add_argument("--min-native-code", type=int, default=67, help="Minimum Android versionCode required")
    parser.add_argument("--en", default="", help="English changelog")
    parser.add_argument("--zh", default="", help="Traditional Chinese changelog")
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
        "changelogEn": args.en,
        "changelogZh": args.zh,
    }
    manifest_path = OTA_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"=== [3/3] Wrote OTA bundle ({len(data)} bytes) & manifest.json ===")
    print(f"  Version: {args.version}")
    print(f"  SHA-256: {sha}")
    print("  Push stepparty/ota/v4/ to GitHub main to deliver this update instantly with ZERO APK reinstall!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
