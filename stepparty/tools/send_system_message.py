#!/usr/bin/env python3
"""Broadcast a system message to all PawParty clients (zero firebase_admin dep):
  1. Writes `appConfig/announcement` in Firestore via REST API (shown once in-app via themed AppDialog).
  2. Sends localized high-priority FCM HTTP v1 push notifications to all users' stored `fcmToken`s.

Usage:
  python3 stepparty/tools/send_system_message.py \\
    --id 2027-01-01-happy-new-year \\
    --icon "⛩️" \\
    --title-en "Happy New Year 2027!" \\
    --title-zh "2027 新年快樂！" \\
    --title-ko "2027 새해 복 많이 받으세요!" \\
    --body-en "..." --body-zh "..." --body-ko "..." \\
    --action-tab pets \\
    --expire-days 7 [--dry-run] [--no-fcm] [--no-inapp]
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2 import service_account

ROOT = Path(__file__).resolve().parent.parent
SA_PATH = Path(os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or (ROOT / "firebase" / "service-account.json"))


def pick_lang(lang: str, en: str, zh: str, ko: str) -> str:
    code = (lang or "en").lower()
    if code.startswith("zh"):
        return zh or en or ko
    if code.startswith("ko"):
        return ko or en or zh
    return en or zh or ko


def to_fs_value(v) -> dict:
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, float):
        return {"doubleValue": v}
    if v is None:
        return {"nullValue": None}
    return {"stringValue": str(v)}


def from_fs_str(fields: dict, key: str) -> str:
    val = fields.get(key)
    if isinstance(val, dict):
        return str(val.get("stringValue") or "").strip()
    return ""


def get_auth(sa_path: Path) -> tuple[str, str]:
    sa_data = json.loads(sa_path.read_text(encoding="utf-8"))
    project_id = sa_data["project_id"]
    creds = service_account.Credentials.from_service_account_file(
        str(sa_path),
        scopes=[
            "https://www.googleapis.com/auth/datastore",
            "https://www.googleapis.com/auth/firebase.messaging",
        ],
    )
    creds.refresh(Request())
    return project_id, creds.token


def http_json(method: str, url: str, token: str, payload: dict | None = None) -> dict:
    headers = {"Authorization": f"Bearer {token}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=20) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else {}


def list_collection_docs(base_url: str, collection_path: str, token: str) -> list[dict]:
    docs: list[dict] = []
    page_token = ""
    while True:
        url = f"{base_url}/{collection_path}?pageSize=300"
        if page_token:
            url += f"&pageToken={page_token}"
        resp = http_json("GET", url, token)
        docs.extend(resp.get("documents", []))
        page_token = resp.get("nextPageToken", "")
        if not page_token:
            break
    return docs


def main() -> int:
    p = argparse.ArgumentParser(description="Send a system announcement + FCM push to all PawParty users")
    p.add_argument("--id", required=True, help="Unique announcement ID (deduped per client)")
    p.add_argument("--icon", default="📣", help="Emoji icon for the in-app dialog")
    p.add_argument("--title-en", required=True)
    p.add_argument("--title-zh", default="")
    p.add_argument("--title-ko", default="")
    p.add_argument("--subtitle-en", default="")
    p.add_argument("--subtitle-zh", default="")
    p.add_argument("--subtitle-ko", default="")
    p.add_argument("--body-en", required=True)
    p.add_argument("--body-zh", default="")
    p.add_argument("--body-ko", default="")
    p.add_argument("--push-body-en", default="", help="Optional shorter push notification body (EN)")
    p.add_argument("--push-body-zh", default="", help="Optional shorter push notification body (ZH)")
    p.add_argument("--push-body-ko", default="", help="Optional shorter push notification body (KO)")
    p.add_argument("--cta-en", default="Let's go!")
    p.add_argument("--cta-zh", default="太棒了！")
    p.add_argument("--cta-ko", default="보러 가기!")
    p.add_argument("--action-tab", default="", choices=["", "party", "pets", "chat", "history", "settings"])
    p.add_argument("--expire-days", type=float, default=7.0, help="Auto-expire in-app dialog after N days (0=never)")
    p.add_argument("--no-inapp", action="store_true", help="Skip writing Firestore appConfig/announcement")
    p.add_argument("--no-fcm", action="store_true", help="Skip sending FCM push notifications")
    p.add_argument("--dry-run", action="store_true", help="Preview payload and target tokens without sending")
    args = p.parse_args()

    now_ms = int(time.time() * 1000)
    expires_at_ms = int(now_ms + args.expire_days * 86400 * 1000) if args.expire_days > 0 else 0

    announcement_doc = {
        "id": args.id,
        "enabled": True,
        "icon": args.icon,
        "titleEn": args.title_en,
        "titleZh": args.title_zh or args.title_en,
        "titleKo": args.title_ko or args.title_en,
        "subtitleEn": args.subtitle_en,
        "subtitleZh": args.subtitle_zh or args.subtitle_en,
        "subtitleKo": args.subtitle_ko or args.subtitle_en,
        "bodyEn": args.body_en,
        "bodyZh": args.body_zh or args.body_en,
        "bodyKo": args.body_ko or args.body_en,
        "ctaEn": args.cta_en,
        "ctaZh": args.cta_zh or args.cta_en,
        "ctaKo": args.cta_ko or args.cta_en,
        "actionTab": args.action_tab,
        "expiresAtMs": expires_at_ms,
        "updatedAt": now_ms,
    }

    if args.dry_run:
        print("[DRY RUN] Firestore appConfig/announcement payload:")
        print(json.dumps(announcement_doc, indent=2, ensure_ascii=False))

    project_id, access_token = get_auth(SA_PATH)
    fs_base = f"https://firestore.googleapis.com/v1/projects/{project_id}/databases/(default)/documents"

    if not args.no_inapp and not args.dry_run:
        fs_payload = {"fields": {k: to_fs_value(v) for k, v in announcement_doc.items()}}
        http_json("PATCH", f"{fs_base}/appConfig/announcement", access_token, fs_payload)
        print(f"Published in-app announcement appConfig/announcement (id={args.id})")

    if not args.no_fcm:
        tokens: dict[str, tuple[str, str]] = {}  # token -> (lang, displayName)
        for doc in list_collection_docs(fs_base, "users", access_token):
            f = doc.get("fields", {})
            tok = from_fs_str(f, "fcmToken")
            if tok:
                lang = from_fs_str(f, "language") or from_fs_str(f, "languageCode") or "zh"
                name = from_fs_str(f, "displayName") or doc.get("name", "").rsplit("/", 1)[-1]
                tokens[tok] = (lang, name)
        for rdoc in list_collection_docs(fs_base, "rooms", access_token):
            room_id = rdoc.get("name", "").rsplit("/", 1)[-1]
            for mdoc in list_collection_docs(fs_base, f"rooms/{room_id}/members", access_token):
                f = mdoc.get("fields", {})
                tok = from_fs_str(f, "fcmToken")
                if tok and tok not in tokens:
                    lang = from_fs_str(f, "language") or from_fs_str(f, "languageCode") or "zh"
                    name = from_fs_str(f, "displayName") or mdoc.get("name", "").rsplit("/", 1)[-1]
                    tokens[tok] = (lang, name)

        print(f"Found {len(tokens)} unique FCM token(s).")
        if args.dry_run:
            for tok, (lang, name) in tokens.items():
                print(f"  [DRY RUN] Would push ({lang}) to {name} ({tok[:16]}...)")
            return 0

        fcm_url = f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send"
        sent = failed = 0
        open_target = "pets" if args.action_tab == "pets" else "social"
        for tok, (lang, name) in tokens.items():
            title = pick_lang(lang, args.title_en, args.title_zh, args.title_ko)
            body = pick_lang(
                lang,
                args.push_body_en or args.body_en,
                args.push_body_zh or args.body_zh,
                args.push_body_ko or args.body_ko,
            )
            fcm_payload = {
                "message": {
                    "token": tok,
                    "data": {
                        "type": "system",
                        "eventId": f"sys_{args.id}",
                        "fromName": "PawParty",
                        "title": f"{args.icon} {title}".strip(),
                        "body": body,
                        "preview": body[:120],
                        "open_target": open_target,
                    },
                    "android": {"priority": "HIGH"},
                }
            }
            try:
                http_json("POST", fcm_url, access_token, fcm_payload)
                sent += 1
            except urllib.error.HTTPError as exc:
                failed += 1
                err_txt = exc.read().decode("utf-8", errors="replace")[:200]
                print(f"  [WARN] FCM send failed for {name}: HTTP {exc.code} {err_txt}")
            except Exception as exc:
                failed += 1
                print(f"  [WARN] FCM send failed for {name}: {exc}")
        print(f"FCM broadcast complete: sent={sent}, failed={failed}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
