#!/usr/bin/env bash
# build.sh - Build MyUnciv (Unciv 5.0.1 + custom mods) desktop JAR into release/

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")}"
UNCIV_DIR="${SCRIPT_DIR}/src/unciv"
REL_DIR="${SCRIPT_DIR}/release"
OUT_JAR="${REL_DIR}/unciv_mod_${VERSION}.jar"

if [ -z "${JAVA_HOME:-}" ] || [ ! -x "${JAVA_HOME}/bin/java" ]; then
    if [ -x "/home/chih/.jdks/jdk-21.0.13.1+2/bin/java" ]; then
        export JAVA_HOME="/home/chih/.jdks/jdk-21.0.13.1+2"
    fi
fi
if [ -n "${JAVA_HOME:-}" ]; then
    export PATH="${JAVA_HOME}/bin:${PATH}"
fi

echo "=== [1/3] Running MyUnciv unit tests (v${VERSION}) ==="
(cd "${UNCIV_DIR}" && ./gradlew :tests:test --tests "com.unciv.logic.map.mapunit.UnitHeroSystemTest" --tests "com.unciv.logic.map.mapunit.HistoricalHeroSystemTest")

echo "=== [2/3] Building desktop JAR (:desktop:dist) ==="
(cd "${UNCIV_DIR}" && ./gradlew :desktop:dist)

BUILT_JAR="${UNCIV_DIR}/desktop/build/libs/Unciv.jar"
if [ ! -f "${BUILT_JAR}" ]; then
    echo "Error: Expected ${BUILT_JAR} was not created." >&2
    exit 1
fi

echo "=== [3/3] Packaging & verifying ${OUT_JAR} ==="
mkdir -p "${REL_DIR}"
cp -f "${BUILT_JAR}" "${OUT_JAR}"

# Verify manifest and UnitHeroData class inside final JAR
unzip -p "${OUT_JAR}" META-INF/MANIFEST.MF | grep -E "Main-Class|Manifest-Version"
javap -cp "${OUT_JAR}" com.unciv.logic.map.mapunit.UnitHeroData >/dev/null

echo "==> Build complete!"
echo "    JAR: ${OUT_JAR} ($(du -h "${OUT_JAR}" | cut -f1))"
echo "    Run: ${JAVA_HOME:-/usr}/bin/java -jar \"${OUT_JAR}\""
