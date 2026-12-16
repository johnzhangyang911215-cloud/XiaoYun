#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
ROOT="$PWD"
CACHE="${BUILD_CACHE:-$HOME/Library/Caches/CodexPixelBuild}"
export JAVA_HOME="${JAVA_HOME:-$CACHE/amazon-corretto-17.jdk/Contents/Home}"
export PATH="$JAVA_HOME/bin:/usr/bin:/bin:$PATH"
BT="${ANDROID_BUILD_TOOLS:-$CACHE/android-15}"
PLATFORM="${ANDROID_JAR:-$CACHE/platform/android-35/android.jar}"
SIGN="${SIGN_DIR:-$HOME/Library/Application Support/CodexPixelLight/sign}"
if ! test -x "$JAVA_HOME/bin/javac" || ! test -x "$BT/aapt2" || ! test -r "$PLATFORM"; then
  echo '请先指定 JAVA_HOME、ANDROID_BUILD_TOOLS 和 ANDROID_JAR 或运行 tools/prepare.sh。' >&2
  exit 1
fi
python3 tools/prepare-vision.py
VIS="$ROOT/.build/vision"
OUT="$ROOT/.build/apk"
APK="$ROOT/dist/Pixel3-Codex.apk"
MANIFEST="android/AndroidManifest.xml"
SRCDIR="android/src/cn/desk/codexlight"
SOURCES=("$SRCDIR"/*.java)
ASSETS="web"
if [[ "${1:-}" == "--vision-check" ]]; then
  OUT="$ROOT/.build/test-apk"
  APK="$OUT/CloudVisionCheck.apk"
  MANIFEST="tests/vision/AndroidManifest.xml"
  ASSETS="$ROOT/.build/vision-fixtures"
  SOURCES=("$SRCDIR/VisionMath.java" "$SRCDIR/Expressions.java" tests/vision/Probe.java)
  test -f "$ASSETS/portrait.jpg"
fi
mkdir -p "$OUT" dist
rm -rf "$OUT/classes" "$OUT/dex"
mkdir -p "$OUT/classes" "$OUT/dex"
"$BT/aapt2" compile --dir android/res -o "$OUT/res.zip"
"$BT/aapt2" link --manifest "$MANIFEST" -o "$OUT/base.apk" -I "$PLATFORM" -A "$ASSETS" -A "$VIS/assets" "$OUT/res.zip"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLATFORM" -classpath "$BT/core-lambda-stubs.jar:$VIS/tensorflow-lite.jar:$VIS/tensorflow-lite-api.jar" -d "$OUT/classes" "${SOURCES[@]}" "$VIS/src/FaceIndex.java"
jar cf "$OUT/classes.jar" -C "$OUT/classes" .
"$BT/d8" --release --min-api 28 --lib "$PLATFORM" --output "$OUT/dex" "$OUT/classes.jar" "$VIS/tensorflow-lite.jar" "$VIS/tensorflow-lite-api.jar"
(cd "$OUT/dex"; zip -qj "$OUT/base.apk" classes.dex)
(cd "$VIS"; zip -q "$OUT/base.apk" lib/arm64-v8a/libtensorflowlite_jni.so)
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
(
  umask 077
  mkdir -p "$SIGN"
  if ! test -f "$SIGN/light.p12"; then
    if ! test -e "$SIGN/pass"; then openssl rand -hex 32 > "$SIGN/pass"; fi
    keytool -genkeypair -noprompt -alias light -keyalg RSA -keysize 3072 -validity 10000 -keystore "$SIGN/light.p12" -storetype PKCS12 -storepass:file "$SIGN/pass" -dname "CN=Codex Desk Light Local"
  fi
)
"$BT/apksigner" sign --ks "$SIGN/light.p12" --ks-pass "file:$SIGN/pass" --v4-signing-enabled false --out "$APK" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$APK"
"$BT/aapt2" dump badging "$APK" | grep -E 'package: name|sdkVersion|targetSdkVersion|uses-permission|launchable-activity|native-code'
ls -lh "$APK"
