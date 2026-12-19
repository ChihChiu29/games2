#!/usr/bin/env python3
"""Create (or update) a GitHub Release on ChihChiu29/games2 and upload the StepParty APK.

Usage:
  python3 publish_github_release.py [--version 3.6] [--notes "Release notes..."]
Reads token from GITHUB_TOKEN env var or stepparty/firebase/github_token.txt (gitignored).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_TOKEN_FILE = ROOT / "firebase" / "github_token.txt"
REPO = "ChihChiu29/games2"


def _load_token() -> str:
    env_tok = os.environ.get("GITHUB_TOKEN", "").strip()
    if env_tok:
        return env_tok
    if DEFAULT_TOKEN_FILE.is_file():
        tok = DEFAULT_TOKEN_FILE.read_text(encoding="utf-8").strip().splitlines()[0].strip()
        if tok:
            return tok
    raise RuntimeError(f"GitHub token not found in GITHUB_TOKEN or {DEFAULT_TOKEN_FILE}")


def _gh_json(method: str, url: str, token: str, payload: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "StepParty-Release-Publisher",
    }
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            body = json.loads(raw)
        except Exception:
            body = {"raw": raw}
        return e.code, body


def main() -> int:
    parser = argparse.ArgumentParser(description="Publish StepParty APK to GitHub Releases")
    parser.add_argument("--version", type=str, default=None, help="Version (default: read from stepparty/VERSION)")
    parser.add_argument("--notes", type=str, default=None, help="Release notes body")
    args = parser.parse_args()

    version = (args.version or (ROOT / "VERSION").read_text(encoding="utf-8").strip()).lstrip("v")
    tag = f"stepparty-v{version}"
    apk_path = ROOT / "release" / f"stepparty_v{version}.apk"
    if not apk_path.is_file():
        print(f"Error: APK not found at {apk_path}", file=sys.stderr)
        return 1

    token = _load_token()
    notes = args.notes or f"StepParty v{version} Android APK release."

    # 1. Check if release already exists for this tag; create if not
    st, rel = _gh_json("GET", f"https://api.github.com/repos/{REPO}/releases/tags/{tag}", token)
    if st == 200:
        print(f"Found existing release {tag} (id={rel['id']})")
    elif st == 404:
        st, rel = _gh_json(
            "POST",
            f"https://api.github.com/repos/{REPO}/releases",
            token,
            {
                "tag_name": tag,
                "target_commitish": "main",
                "name": f"StepParty v{version}",
                "body": notes,
                "draft": False,
                "prerelease": False,
            },
        )
        if st not in (200, 201):
            print(f"Error creating release {tag}: HTTP {st} {rel}", file=sys.stderr)
            return 1
        print(f"Created release {tag} (id={rel['id']})")
    else:
        print(f"Error querying release {tag}: HTTP {st} {rel}", file=sys.stderr)
        return 1

    # 2. Delete existing asset with the same filename if re-uploading
    apk_name = apk_path.name
    for asset in rel.get("assets", []):
        if asset.get("name") == apk_name:
            del_st, _ = _gh_json(
                "DELETE",
                f"https://api.github.com/repos/{REPO}/releases/assets/{asset['id']}",
                token,
            )
            print(f"Deleted old asset {apk_name} (HTTP {del_st})")

    # 3. Upload APK binary to GitHub Releases upload_url
    upload_base = rel["upload_url"].split("{", 1)[0]
    upload_url = f"{upload_base}?name={urllib.parse.quote(apk_name)}"
    apk_bytes = apk_path.read_bytes()
    req = urllib.request.Request(
        upload_url,
        data=apk_bytes,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/vnd.android.package-archive",
            "Content-Length": str(len(apk_bytes)),
            "User-Agent": "StepParty-Release-Publisher",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            uploaded = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        print(f"Error uploading asset: HTTP {e.code} {e.read().decode('utf-8', errors='replace')}", file=sys.stderr)
        return 1

    print(f"Uploaded {apk_name} ({len(apk_bytes)} bytes)!")
    print(f"Release page: {rel.get('html_url')}")
    print(f"APK URL:      {uploaded.get('browser_download_url')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
