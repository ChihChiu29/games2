#!/usr/bin/env bash
# build.sh - Run unit tests and build signed StepParty Android APK into release/

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")}"
ANDROID_DIR="${SCRIPT_DIR}/src/android"
REL_DIR="${SCRIPT_DIR}/release"
OUT_APK="${REL_DIR}/stepparty_v${VERSION}.apk"

if [ -z "${JAVA_HOME:-}" ] || [ ! -x "${JAVA_HOME}/bin/java" ]; then
    if [ -x "/home/chih/.jdks/jdk-21.0.13.1+2/bin/java" ]; then
        export JAVA_HOME="/home/chih/.jdks/jdk-21.0.13.1+2"
    fi
fi
if [ -n "${JAVA_HOME:-}" ]; then
    export PATH="${JAVA_HOME}/bin:${PATH}"
fi

ANDROID_SDK="${ANDROID_HOME:-/home/chih/Android/Sdk}"
BUILD_TOOLS="${ANDROID_SDK}/build-tools/35.0.0"

if [ -f "${ANDROID_DIR}/app/google-services.json" ]; then
    echo "=== Firebase config detected: ${ANDROID_DIR}/app/google-services.json ==="
else
    echo "=== NOTE: app/google-services.json not found yet (APK will build, drop google-services.json & rebuild to connect to your Firebase project) ==="
fi

echo "=== [0/3] Typechecking & bundling React Native JS (v${VERSION}) ==="
mkdir -p "${ANDROID_DIR}/app/src/main/assets"
(cd "${SCRIPT_DIR}/src/rn" && npm run typecheck && npm run bundle:android)

echo "=== [1/3] Running Android unit tests & building APK (v${VERSION}) ==="
cat > "${ANDROID_DIR}/local.properties" <<EOF
sdk.dir=${ANDROID_SDK}
EOF
(cd "${ANDROID_DIR}" && ./gradlew --no-daemon --max-workers=2 :app:testDebugUnitTest :app:assembleDebug)

BUILT_APK="${ANDROID_DIR}/app/build/outputs/apk/debug/app-debug.apk"
if [ ! -f "${BUILT_APK}" ]; then
    echo "Error: Expected ${BUILT_APK} was not created." >&2
    exit 1
fi

echo "=== [2/3] Aligning and verifying ${OUT_APK} ==="
mkdir -p "${REL_DIR}"
rm -f "${OUT_APK}" "${OUT_APK}.idsig"
cp -f "${BUILT_APK}" "${OUT_APK}"

"${BUILD_TOOLS}/zipalign" -c 4 "${OUT_APK}"
"${BUILD_TOOLS}/apksigner" verify --verbose "${OUT_APK}"

echo "=== [3/3] Checking bundled sticker drawables & RN Hermes bundle inside APK ==="
STICKER_COUNT=$(unzip -l "${OUT_APK}" | grep -c "ic_char_.*\.png" || true)
echo "Bundled animated sticker frames: ${STICKER_COUNT}"
if [ "${STICKER_COUNT}" -lt 32 ]; then
    echo "Error: Expected 32 sticker frames (16 starter + 16 Santa) inside APK, found ${STICKER_COUNT}" >&2
    exit 1
fi
APK_LIST=$(unzip -Z1 "${OUT_APK}")
if ! grep -qx "assets/index.android.bundle" <<< "${APK_LIST}"; then
    echo "Error: Missing assets/index.android.bundle inside APK!" >&2
    exit 1
fi
if ! grep -q "libhermes.so" <<< "${APK_LIST}"; then
    echo "Error: Missing libhermes.so inside APK!" >&2
    exit 1
fi
echo "Verified assets/index.android.bundle and libhermes.so inside APK!"

echo "==> Build complete!"
echo "    APK: ${OUT_APK} ($(du -h "${OUT_APK}" | cut -f1))"
