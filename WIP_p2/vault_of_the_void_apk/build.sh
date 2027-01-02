#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
exec python3 patch_votv_apk.py "$@"
