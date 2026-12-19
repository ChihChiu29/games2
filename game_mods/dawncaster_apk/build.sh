#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
exec python3 patch_dc_apk.py "$@"
