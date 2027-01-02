#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
STEPPARTY_DIR="$(cd "$WEB_DIR/.." && pwd)"
TOKEN_FILE="${CLOUDFLARE_TOKEN_FILE:-$STEPPARTY_DIR/firebase/cloudflare_token.txt}"
PROJECT_NAME="${CLOUDFLARE_PAGES_PROJECT:-pawparty}"
BRANCH="${CLOUDFLARE_PAGES_BRANCH:-main}"

if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]]; then
  if [[ ! -f "$TOKEN_FILE" ]]; then
    echo "Error: Cloudflare token file not found at $TOKEN_FILE" >&2
    echo "Create it (gitignored, chmod 600) with:" >&2
    echo "  CLOUDFLARE_API_TOKEN=<your_token>" >&2
    echo "  CLOUDFLARE_ACCOUNT_ID=<your_account_id>" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "$TOKEN_FILE"
  set +a
fi

# Quick JS syntax check before deploying
node --check "$WEB_DIR/app.js"

# Stage only public web files (never upload README.md or script/)
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT
mkdir -p "$STAGE_DIR/assets"
cp "$WEB_DIR/index.html" "$WEB_DIR/styles.css" "$WEB_DIR/app.js" "$STAGE_DIR/"
cp "$WEB_DIR/assets/icon.png" "$STAGE_DIR/assets/icon.png"

echo "Deploying PawParty website to Cloudflare Pages ($PROJECT_NAME / $BRANCH)..."
CI=true HOME="${HOME:-/tmp/wrangler-home}" npm_config_cache="${npm_config_cache:-/tmp/npm-cache}" \
  npx --yes wrangler@3 pages deploy "$STAGE_DIR" \
  --project-name="$PROJECT_NAME" \
  --branch="$BRANCH" \
  --commit-dirty=true

echo "Verifying live site..."
curl -sI "https://pawparty-en9.pages.dev/" | head -n 5
