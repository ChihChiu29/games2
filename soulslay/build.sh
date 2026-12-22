#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="${ROOT_DIR}/src"
REL_DIR="${ROOT_DIR}/release"
VERSION="$(tr -d '[:space:]' < "${ROOT_DIR}/VERSION")"
OUT_APK="${REL_DIR}/soulslay_${VERSION}.apk"

# Locate JDK 21 if JAVA_HOME is unset
if [ -z "${JAVA_HOME:-}" ] || [ ! -x "${JAVA_HOME}/bin/java" ]; then
  if [ -x "/home/chih/.jdks/jdk-21.0.13.1+2/bin/java" ]; then
    export JAVA_HOME="/home/chih/.jdks/jdk-21.0.13.1+2"
  fi
fi
if [ -n "${JAVA_HOME:-}" ]; then
  export PATH="${JAVA_HOME}/bin:${PATH}"
fi

# Locate Android SDK
if [ -z "${ANDROID_HOME:-}" ] && [ -d "/home/chih/Android/Sdk" ]; then
  export ANDROID_HOME="/home/chih/Android/Sdk"
fi
export ANDROID_SDK_ROOT="${ANDROID_HOME:-}"

echo "=== [1/5] Running Vitest Engine Tests ==="
cd "${SRC_DIR}"
npm test

echo "=== [2/5] Building TypeScript + Vite Web Bundle ==="
npm run build

if [ "${1:-}" = "--web-only" ]; then
  echo "Web-only build complete: ${SRC_DIR}/dist"
  exit 0
fi

echo "=== [3/5] Syncing Capacitor Android Project ==="
if [ ! -d "${SRC_DIR}/android" ]; then
  npx cap add android
fi

# Enforce 100% offline + landscape in AndroidManifest.xml
MANIFEST="${SRC_DIR}/android/app/src/main/AndroidManifest.xml"
python3 - "${MANIFEST}" <<'PY'
import sys, re
path = sys.argv[1]
txt = open(path, 'r', encoding='utf-8').read()
# Remove INTERNET permission to guarantee 100% offline operation
txt = re.sub(r'\s*<uses-permission[^>]*android\.permission\.INTERNET[^>]*/>\s*', '\n', txt)
# Lock landscape orientation on MainActivity
if 'android:screenOrientation=' not in txt:
    txt = txt.replace(
        'android:name=".MainActivity"',
        'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"'
    )
open(path, 'w', encoding='utf-8').write(txt)
PY

# Wire VERSION into android/app/build.gradle versionName and clean old release APKs
GRADLE_FILE="${SRC_DIR}/android/app/build.gradle"
python3 - "${GRADLE_FILE}" "${VERSION}" <<'PY'
import sys, re
path, ver = sys.argv[1], sys.argv[2]
txt = open(path, 'r', encoding='utf-8').read()
txt = re.sub(r'versionName\s+"[^"]*"', f'versionName "{ver}"', txt)
open(path, 'w', encoding='utf-8').write(txt)
PY

npx cap sync android

echo "=== [4/5] Building Android APK (Gradle) ==="
printf 'sdk.dir=%s\n' "${ANDROID_HOME}" > "${SRC_DIR}/android/local.properties"
cd "${SRC_DIR}/android"
./gradlew assembleDebug --no-daemon

RAW_APK="${SRC_DIR}/android/app/build/outputs/apk/debug/app-debug.apk"
mkdir -p "${REL_DIR}"

echo "=== [5/5] Aligning & Verifying APK ==="
BUILD_TOOLS="$(ls -d "${ANDROID_HOME}"/build-tools/* | sort -V | tail -n 1)"
"${BUILD_TOOLS}/zipalign" -f -p 4 "${RAW_APK}" "${OUT_APK}"

# Re-sign aligned APK with Android debug keystore so v1/v2/v3 signatures are valid
DEBUG_KS="${HOME}/.android/debug.keystore"
if [ ! -f "${DEBUG_KS}" ]; then
  mkdir -p "${HOME}/.android"
  keytool -genkey -v -keystore "${DEBUG_KS}" -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US"
fi
"${BUILD_TOOLS}/apksigner" sign \
  --v4-signing-enabled false \
  --ks "${DEBUG_KS}" \
  --ks-pass pass:android \
  --ks-key-alias androiddebugkey \
  --key-pass pass:android \
  "${OUT_APK}"
rm -f "${REL_DIR}"/*.idsig

"${BUILD_TOOLS}/zipalign" -c -v 4 "${OUT_APK}" >/dev/null
"${BUILD_TOOLS}/apksigner" verify --verbose "${OUT_APK}"

echo "=== Build Complete: ${OUT_APK} ==="
ls -lh "${OUT_APK}"
