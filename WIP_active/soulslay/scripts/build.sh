#!/usr/bin/env bash
set -euo pipefail

# Usage:
#   ./scripts/build.sh           # Runs tests, builds OTA bundle (ota/v1/) AND Shell APK (release/soulslay_v<SHELL>_content_v<CONTENT>.apk)
#   ./scripts/build.sh --ota     # Runs tests, builds web bundle & updates ota/v1/ (soulslay_ota.zip + manifest.json) ONLY (no APK rebuild)
#   ./scripts/build.sh --web-only

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="${ROOT_DIR}/src"
REL_DIR="${ROOT_DIR}/release"
OTA_DIR="${ROOT_DIR}/ota/v1"
SHELL_VERSION="$(tr -d '[:space:]' < "${SRC_DIR}/VERSION")"
CONTENT_VERSION="$(tr -d '[:space:]' < "${SRC_DIR}/CONTENT_VERSION")"
SHELL_VERSION_CODE=11
OUT_APK="${REL_DIR}/soulslay_v${SHELL_VERSION}_content_v${CONTENT_VERSION}.apk"
OTA_ZIP="${OTA_DIR}/soulslay_ota.zip"
OTA_MANIFEST="${OTA_DIR}/manifest.json"
MODE="${1:-all}"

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

echo "=== [1/5] Running Vitest Engine Tests (Shell v${SHELL_VERSION} / Content v${CONTENT_VERSION}) ==="
cd "${SRC_DIR}"
npm test

echo "=== [2/5] Building TypeScript + Vite Web Bundle (Content v${CONTENT_VERSION}) ==="
npm run build

if [ "${MODE}" = "--web-only" ]; then
  echo "Web-only build complete: ${SRC_DIR}/dist"
  exit 0
fi

echo "=== [3/5] Packaging GitHub OTA Bundle (${OTA_ZIP}) ==="
mkdir -p "${OTA_DIR}"
rm -f "${OTA_ZIP}"
(cd "${SRC_DIR}/dist" && zip -q -r -9 "${OTA_ZIP}" .)
OTA_SHA256="$(sha256sum "${OTA_ZIP}" | awk '{print $1}')"
cat > "${OTA_MANIFEST}" <<EOF
{
  "contentVersion": "${CONTENT_VERSION}",
  "minShellVersionCode": ${SHELL_VERSION_CODE},
  "bundleUrl": "https://raw.githubusercontent.com/ChihChiu29/games2/main/soulslay/ota/v1/soulslay_ota.zip",
  "sha256": "${OTA_SHA256}",
  "shellVersion": "${SHELL_VERSION}"
}
EOF
echo "OTA packaged: ${OTA_ZIP} ($(du -h "${OTA_ZIP}" | cut -f1)), sha256=${OTA_SHA256}"

if [ "${MODE}" = "--ota" ]; then
  echo "=== OTA-only build complete! Push soulslay/ota/v1/ to GitHub to publish. ==="
  exit 0
fi

echo "=== [4/5] Syncing Capacitor Android Shell (v${SHELL_VERSION}, code ${SHELL_VERSION_CODE}) ==="
if [ ! -d "${SRC_DIR}/android" ]; then
  npx cap add android
fi

# Ensure AndroidManifest has INTERNET (for GitHub OTA checks only), allowBackup=false, & sensorLandscape
MANIFEST="${SRC_DIR}/android/app/src/main/AndroidManifest.xml"
python3 - "${MANIFEST}" <<'PY'
import sys, re
path = sys.argv[1]
txt = open(path, 'r', encoding='utf-8').read()
if 'android.permission.INTERNET' not in txt:
    txt = txt.replace(
        '<application',
        '<uses-permission android:name="android.permission.INTERNET" />\n\n    <application',
        1
    )
txt = re.sub(r'android:allowBackup="true"', 'android:allowBackup="false"', txt)
if 'android:allowBackup=' not in txt:
    txt = txt.replace('<application', '<application\n        android:allowBackup="false"', 1)
if 'android:screenOrientation=' not in txt:
    txt = txt.replace(
        'android:name=".MainActivity"',
        'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"'
    )
open(path, 'w', encoding='utf-8').write(txt)
PY

# Wire SHELL_VERSION, SHELL_VERSION_CODE, and BUNDLED_CONTENT_VERSION into app/build.gradle
GRADLE_FILE="${SRC_DIR}/android/app/build.gradle"
python3 - "${GRADLE_FILE}" "${SHELL_VERSION}" "${SHELL_VERSION_CODE}" "${CONTENT_VERSION}" <<'PY'
import sys, re
path, sver, scode, cver = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
txt = open(path, 'r', encoding='utf-8').read()
txt = re.sub(r'versionCode\s+\d+', f'versionCode {scode}', txt)
txt = re.sub(r'versionName\s+"[^"]*"', f'versionName "{sver}"', txt)
if 'buildFeatures' not in txt:
    txt = txt.replace(
        'defaultConfig {',
        'buildFeatures {\n        buildConfig = true\n    }\n    defaultConfig {',
        1
    )
if 'BUNDLED_CONTENT_VERSION' in txt:
    txt = re.sub(
        r'buildConfigField\s+"String",\s+"BUNDLED_CONTENT_VERSION",\s+"\\"[^"]*\\""',
        f'buildConfigField "String", "BUNDLED_CONTENT_VERSION", "\\"{cver}\\""',
        txt
    )
else:
    txt = txt.replace(
        f'versionName "{sver}"',
        f'versionName "{sver}"\n        buildConfigField "String", "BUNDLED_CONTENT_VERSION", "\\"{cver}\\""',
        1
    )
open(path, 'w', encoding='utf-8').write(txt)
PY

npx cap sync android

echo "=== [5/5] Building & Verifying Shell APK (${OUT_APK}) ==="
printf 'sdk.dir=%s\n' "${ANDROID_HOME}" > "${SRC_DIR}/android/local.properties"
cd "${SRC_DIR}/android"
./gradlew assembleDebug --no-daemon

RAW_APK="${SRC_DIR}/android/app/build/outputs/apk/debug/app-debug.apk"
mkdir -p "${REL_DIR}"
rm -f "${REL_DIR}"/*.apk "${REL_DIR}"/*.idsig

BUILD_TOOLS="$(ls -d "${ANDROID_HOME}"/build-tools/* | sort -V | tail -n 1)"
"${BUILD_TOOLS}/zipalign" -f -p 4 "${RAW_APK}" "${OUT_APK}"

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

echo "=== Build Complete ==="
echo "  Shell APK:   ${OUT_APK} ($(du -h "${OUT_APK}" | cut -f1))"
echo "  OTA Bundle:  ${OTA_ZIP} ($(du -h "${OTA_ZIP}" | cut -f1))"
echo "  OTA Manifest:${OTA_MANIFEST}"
