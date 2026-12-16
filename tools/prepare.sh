#!/bin/bash
# Local build cache for this Apple Silicon Mac. No system SDK, profiles or signing files changed.
set -eu
CACHE="${BUILD_CACHE:-$HOME/Library/Caches/CodexPixelBuild}"
mkdir -p "$CACHE"
cd "$CACHE"
fetch_build_file() {
  local name="$1" remote="$2" digest="$3"
  if ! test -f "$name"; then
    curl --proto '=https' --proto-redir '=https' -fL --retry 3 --connect-timeout 30 "$remote" -o "$name.part"
    printf '%s  %s\n' "$digest" "$name.part" | shasum -a 256 -c -
    mv "$name.part" "$name"
  fi
  printf '%s  %s\n' "$digest" "$name" | shasum -a 256 -c -
}
fetch_build_file platform.zip 'https://dl.google.com/android/repository/platform-35_r02.zip' '0988cacad01b38a18a47bac14a0695f246bc76c1b06c0eeb8eb0dc825ab0c8e0'
fetch_build_file tools.zip 'https://dl.google.com/android/repository/build-tools_r35_macosx.zip' '530cdbd1ec315e1477624d7ed2f0f2962108d69f36eddba5894cef9ea2cedb48'
fetch_build_file jdk.tar.gz 'https://corretto.aws/downloads/resources/17.0.21.1.2/amazon-corretto-17.0.21.1.2-macosx-aarch64.tar.gz' '111f743800958e4b013f46a53c7f86dd43a0815a0ca8407a52ed699d2d855b60'
if ! test -r platform/android-35/android.jar; then unzip -qo platform.zip -d platform; fi
if ! test -x android-15/aapt2; then unzip -qo tools.zip; fi
if ! test -x amazon-corretto-17.jdk/Contents/Home/bin/javac; then tar -xzf jdk.tar.gz; fi
test -x android-15/d8
test -x android-15/apksigner
test -x android-15/zipalign
android-15/aapt2 version
amazon-corretto-17.jdk/Contents/Home/bin/javac -version
