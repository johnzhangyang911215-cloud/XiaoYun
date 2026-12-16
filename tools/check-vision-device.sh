#!/bin/bash
# Temporary self-contained app: a reference portrait, no permissions, no access to the main app.
set -euo pipefail
cd "$(dirname "$0")/.."
serial="${1:?Use the USB serial of a connected Pixel 3}"
pkg=cn.desk.cloudvisioncheck
test "$(adb -s "$serial" shell getprop ro.product.device |tr -d '\r')" = "blueline"
test -z "$(adb -s "$serial" shell pm list packages "$pkg" |tr -d '\r')"
fixture=.build/vision-fixtures/portrait.jpg
mkdir -p .build/vision-fixtures
if ! test -f "$fixture"; then
  curl -fsSL --proto '=https' --proto-redir '=https' --retry 2 https://storage.googleapis.com/mediapipe-assets/portrait.jpg -o "$fixture"
fi
printf 'a6f11efaa834706db23f275b6115058fa87fc7f14362681e6abe14e82749de3e  %s\n' "$fixture" | shasum -a 256 -c -
tools/build-android.sh --vision-check
adb -s "$serial" install --no-streaming .build/test-apk/CloudVisionCheck.apk
trap 'adb -s "$serial" uninstall "$pkg"' EXIT
adb -s "$serial" shell am instrument -w -r "$pkg/cn.desk.codexlight.Probe" |tee .build/vision-instrumentation.txt
grep -q 'outcome=PASS' .build/vision-instrumentation.txt
