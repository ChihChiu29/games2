#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 patch_sor4_apk.py
