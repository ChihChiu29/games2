#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(cat "${SCRIPT_DIR}/VERSION")}"
OUT_DIR="${SCRIPT_DIR}/release"
OUT_ZIP="${OUT_DIR}/doomtype_${VERSION}_web.zip"

echo "=== Building DoomType ${VERSION} (HTML5 Pixel-Art Web Bundle) ==="

# 1. Syntax check all JS modules
for f in "${SCRIPT_DIR}"/web/js/*.js; do
  node --check "$f"
done

# 2. Run typing engine unit tests
node "${SCRIPT_DIR}/tests/test_typing.mjs"

# 3. Package portable web zip
mkdir -p "${OUT_DIR}"
rm -f "${OUT_ZIP}"
(cd "${SCRIPT_DIR}/web" && zip -rq "${OUT_ZIP}" .)

echo "=== Successfully built ${OUT_ZIP} ($(du -h "${OUT_ZIP}" | cut -f1)) ==="
echo "Play locally: cd ${SCRIPT_DIR}/web && python3 -m http.server 8080"
