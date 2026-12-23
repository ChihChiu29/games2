#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 patch_itb_apk.py "$@"
