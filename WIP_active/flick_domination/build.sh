#!/usr/bin/env bash
# Build Flick Domination signed Android APK into release/flick_domination_v<VERSION>.apk
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VERSION="${1:-$(tr -d '[:space:]' < "${SCRIPT_DIR}/VERSION")}"
ANDROID_DIR="${SCRIPT_DIR}/src/android"
BUILD_DIR="${ANDROID_DIR}/build"
REL_DIR="${SCRIPT_DIR}/release"
OUT_APK="${REL_DIR}/flick_domination_v${VERSION}.apk"

# Locate JDK 21
if [ -z "${JAVA_HOME:-}" ] || [ ! -x "${JAVA_HOME}/bin/javac" ]; then
  if [ -x "/home/chih/.jdks/jdk-21.0.13.1+2/bin/javac" ]; then
    export JAVA_HOME="/home/chih/.jdks/jdk-21.0.13.1+2"
  fi
fi
export PATH="${JAVA_HOME}/bin:${PATH}"

# Locate Node 20+
if ! node -v 2>/dev/null | grep -qE '^v(2[0-9]|[3-9][0-9])'; then
  for p in "$HOME/.nvm/versions/node"/v2*/bin /usr/local/bin; do
    if [ -x "$p/node" ]; then
      export PATH="$p:$PATH"
      break
    fi
  done
fi

ANDROID_SDK="${ANDROID_HOME:-/home/chih/Android/Sdk}"
BUILD_TOOLS="${ANDROID_SDK}/build-tools/35.0.0"
ANDROID_JAR="${ANDROID_SDK}/platforms/android-35/android.jar"
KEYSTORE="${ANDROID_DIR}/debug.keystore"

# Compute monotonic integer versionCode from semver
IFS='.' read -r V_MAJ V_MIN V_PAT <<< "${VERSION}"
VERSION_CODE=$(( 1000 + ${V_MAJ:-0} * 10000 + ${V_MIN:-1} * 100 + ${V_PAT:-0} ))
[ "${VERSION_CODE}" -lt 1 ] && VERSION_CODE=1

echo "=== [1/6] Running core unit tests & building Vite bundle (v${VERSION}) ==="
(cd "${SCRIPT_DIR}" && npm test && npm run build)

echo "=== [2/6] Staging web bundle into Android assets ==="
rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/res_flat" "${BUILD_DIR}/gen" "${BUILD_DIR}/classes" "${BUILD_DIR}/dex" "${BUILD_DIR}/assets/web" "${REL_DIR}"
cp -R "${SCRIPT_DIR}/dist/." "${BUILD_DIR}/assets/web/"

echo "=== [3/6] Compiling Android resources with aapt2 ==="
"${BUILD_TOOLS}/aapt2" compile --dir "${ANDROID_DIR}/res" -o "${BUILD_DIR}/res_flat/res.zip"
"${BUILD_TOOLS}/aapt2" link \
  -I "${ANDROID_JAR}" \
  --manifest "${ANDROID_DIR}/AndroidManifest.xml" \
  --version-code "${VERSION_CODE}" \
  --version-name "${VERSION}" \
  --min-sdk-version 26 \
  --target-sdk-version 35 \
  --java "${BUILD_DIR}/gen" \
  -A "${BUILD_DIR}/assets" \
  -o "${BUILD_DIR}/unaligned.apk" \
  "${BUILD_DIR}/res_flat/res.zip"

echo "=== [4/6] Compiling Java & converting to DEX ==="
javac --release 11 \
  -classpath "${ANDROID_JAR}" \
  -d "${BUILD_DIR}/classes" \
  "${ANDROID_DIR}/java/com/flickdomination/app/MainActivity.java" \
  "${BUILD_DIR}/gen/com/flickdomination/app/R.java"

"${BUILD_TOOLS}/d8" \
  --min-api 26 \
  --lib "${ANDROID_JAR}" \
  --output "${BUILD_DIR}/dex" \
  $(find "${BUILD_DIR}/classes" -name '*.class')

echo "=== [5/6] Packing, zipaligning & signing APK ==="
(cd "${BUILD_DIR}/dex" && jar uf "${BUILD_DIR}/unaligned.apk" classes.dex)

if [ ! -f "${KEYSTORE}" ]; then
  keytool -genkeypair -v \
    -keystore "${KEYSTORE}" \
    -storepass android -keypass android \
    -alias flickdomdebug \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Flick Domination Debug,O=FlickDomination,C=US"
fi

"${BUILD_TOOLS}/zipalign" -f -p 4 "${BUILD_DIR}/unaligned.apk" "${BUILD_DIR}/aligned.apk"
"${BUILD_TOOLS}/apksigner" sign \
  --ks "${KEYSTORE}" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --ks-key-alias flickdomdebug \
  --out "${OUT_APK}" \
  "${BUILD_DIR}/aligned.apk"

echo "=== [6/6] Verifying APK ==="
"${BUILD_TOOLS}/zipalign" -c 4 "${OUT_APK}"
"${BUILD_TOOLS}/apksigner" verify --verbose "${OUT_APK}"
rm -f "${OUT_APK}.idsig"

echo "=== Built & verified: ${OUT_APK} ==="
ls -lh "${OUT_APK}"
