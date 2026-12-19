#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-8080}"
cd "${SCRIPT_DIR}"
exec uvicorn app:app --host "${HOST}" --port "${PORT}"
