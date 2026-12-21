#!/usr/bin/env python3
"""Purge expired StepParty documents from Cloud Firestore (Spark Free Tier friendly).

Designed to be run monthly alongside banner updates (`publish_gacha_season.py`).
Deletes any document whose `expireAt` Firestore Timestamp is in the past:
  - rooms/{roomId}/postcards  (14-day TTL for unaccepted/unclaimed transit mail)
  - users/{uid}/postcards     (180-day sliding TTL for inactive users' 5♥ souvenirs)
  - rooms/{roomId}/members    (180-day sliding TTL for inactive room members)
  - rooms/{roomId}/weekEntries(180-day sliding TTL for old weekly entries)
  - users/{uid}/gacha         (180-day sliding TTL for inactive users' gacha/pet state)
  - users/{uid}/stepYears     (180-day sliding TTL for inactive users' step history)
  - users/{uid}               (180-day sliding TTL for inactive user profiles)

Usage:
  python3 stepparty/tools/cleanup_expired_firestore.py --dry-run
  python3 stepparty/tools/cleanup_expired_firestore.py
"""

from __future__ import annotations

import argparse
import datetime
import os
import sys
from pathlib import Path

import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1 import FieldFilter

COLLECTION_GROUPS = [
    "postcards",
    "socialEvents",
    "bulletin",
    "kickVotes",
    "kicks",
    "members",
    "weekEntries",
    "gacha",
    "stepYears",
    "users",
]


def main() -> int:
    parser = argparse.ArgumentParser(description="Purge expired StepParty Firestore docs (expireAt < now)")
    parser.add_argument("--dry-run", action="store_true", help="List expired docs without deleting")
    args = parser.parse_args()

    default_key = Path(__file__).resolve().parent.parent / "firebase" / "service-account.json"
    key_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS") or (str(default_key) if default_key.is_file() else None)
    if not firebase_admin._apps:
        if key_path:
            firebase_admin.initialize_app(credentials.Certificate(key_path))
        else:
            firebase_admin.initialize_app()

    db = firestore.client()
    now = datetime.datetime.now(datetime.timezone.utc)
    total = 0

    for cg in COLLECTION_GROUPS:
        # Collection-group scan on `expireAt < now` (uses built-in single-field index if present,
        # or falls back to scanning docs if collection-group single-field index isn't enabled).
        expired_refs = []
        try:
            q = db.collection_group(cg).where(filter=FieldFilter("expireAt", "<", now))
            for doc in q.stream():
                expired_refs.append(doc.reference)
        except Exception:
            # Fallback: scan documents directly without requiring a collection-group index
            if cg == "users":
                for doc in db.collection("users").stream():
                    exp = doc.to_dict().get("expireAt")
                    if isinstance(exp, datetime.datetime) and exp < now:
                        expired_refs.append(doc.reference)
            elif cg in ("gacha", "stepYears"):
                for uref in db.collection("users").list_documents():
                    for doc in uref.collection(cg).stream():
                        exp = doc.to_dict().get("expireAt")
                        if isinstance(exp, datetime.datetime) and exp < now:
                            expired_refs.append(doc.reference)
            elif cg in ("members", "weekEntries", "socialEvents", "bulletin", "kickVotes", "kicks"):
                for rref in db.collection("rooms").list_documents():
                    for doc in rref.collection(cg).stream():
                        exp = doc.to_dict().get("expireAt")
                        if isinstance(exp, datetime.datetime) and exp < now:
                            expired_refs.append(doc.reference)
            elif cg == "postcards":
                for rref in db.collection("rooms").list_documents():
                    for doc in rref.collection("postcards").stream():
                        exp = doc.to_dict().get("expireAt")
                        if isinstance(exp, datetime.datetime) and exp < now:
                            expired_refs.append(doc.reference)
                for uref in db.collection("users").list_documents():
                    for doc in uref.collection("postcards").stream():
                        exp = doc.to_dict().get("expireAt")
                        if isinstance(exp, datetime.datetime) and exp < now:
                            expired_refs.append(doc.reference)

        if not expired_refs:
            print(f"[{cg}] 0 expired docs")
            continue

        total += len(expired_refs)
        if args.dry_run:
            print(f"[{cg}] DRY RUN — would delete {len(expired_refs)} expired doc(s):")
            for ref in expired_refs[:10]:
                print(f"    {ref.path}")
            if len(expired_refs) > 10:
                print(f"    ... +{len(expired_refs) - 10} more")
        else:
            batch = db.batch()
            count = 0
            for ref in expired_refs:
                batch.delete(ref)
                count += 1
                if count % 400 == 0:
                    batch.commit()
                    batch = db.batch()
            if count % 400 != 0:
                batch.commit()
            print(f"[{cg}] Deleted {len(expired_refs)} expired doc(s)")

    mode = "would delete" if args.dry_run else "deleted"
    print(f"Done — {mode} {total} expired Firestore document(s) total.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
