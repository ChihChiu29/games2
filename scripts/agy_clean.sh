#!/usr/bin/env bash
set -euo pipefail

# Clean up Antigravity CLI conversations older than 30 days (default).
# Usage:
#   ./scripts/agy_clean.sh                 # interactive cleanup (>30d)
#   ./scripts/agy_clean.sh --dry-run       # preview only
#   ./scripts/agy_clean.sh -y              # non-interactive (e.g. cron)
#   ./scripts/agy_clean.sh 14d --dry-run   # custom duration

AGY_BIN="$(command -v agy || echo "$HOME/.local/bin/agy")"
if [[ ! -x "$AGY_BIN" ]]; then
  echo "Error: agy binary not found in PATH or $HOME/.local/bin/agy" >&2
  exit 1
fi

OLDER_THAN="30d"
if [[ $# -gt 0 && "$1" != -* ]]; then
  OLDER_THAN="$1"
  shift
fi

exec "$AGY_BIN" conversations clean --older-than "$OLDER_THAN" "$@"
