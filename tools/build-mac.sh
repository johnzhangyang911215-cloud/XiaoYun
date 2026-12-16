#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p .build dist
stage="$(mktemp -d "$PWD/.build/mac.XXXXXXXX")"
APP="$stage/Codex 状态灯.app"
DIR="$APP/Contents"
mkdir -p "$DIR/MacOS" "$DIR/Resources" .build/AppIcon.iconset
test -f windows/frames/atlas.json
for arch in arm64 x86_64; do
  /usr/bin/swiftc -swift-version 5 -target "$arch-apple-macosx13.0" -O mac/Presence.swift mac/Stories.swift mac/Status.swift mac/Link.swift mac/KnockPanel.swift mac/HostUsage.swift mac/FloatingPet.swift mac/main.swift -o ".build/CodexLight-$arch" -framework AppKit -framework IOKit -framework ImageIO -lsqlite3
done
lipo -create .build/CodexLight-arm64 .build/CodexLight-x86_64 -output .build/CodexLight
cp .build/CodexLight "$DIR/MacOS/CodexLight"
cp mac/Info.plist "$DIR/Info.plist"
for wh in 16 32 128 256 512; do
  sips -s format png -z "$wh" "$wh" mac/AppIcon.png --out ".build/AppIcon.iconset/icon_${wh}x${wh}.png" >/dev/null
  sips -s format png -z "$((wh*2))" "$((wh*2))" mac/AppIcon.png --out ".build/AppIcon.iconset/icon_${wh}x${wh}@2x.png" >/dev/null
done
iconutil -c icns -o "$DIR/Resources/AppIcon.icns" .build/AppIcon.iconset
cp dist/Pixel3-Codex.apk "$DIR/Resources/"
cp 说明.html "$DIR/Resources/"
cp Help.html "$DIR/Resources/"
mkdir -p "$DIR/Resources/screens" "$DIR/Resources/frames"
cp screens/*.webp "$DIR/Resources/screens/"
cp windows/frames/*.webp windows/frames/atlas.json "$DIR/Resources/frames/"
plutil -lint "$DIR/Info.plist"
codesign --force --sign - "$APP"
codesign --verify --deep --strict --verbose=2 "$APP"
for arch in arm64 x86_64;do
  lipo -archs "$DIR/MacOS/CodexLight" | tr ' ' '\n' | grep -qx "$arch"
done
output="dist/Codex 状态灯.app"
if test -d "$output";then mv "$output" "$stage/previous.app";fi
if ! mv "$APP" "$output";then
  if test -d "$stage/previous.app";then mv "$stage/previous.app" "$output";fi
  exit 1
fi
rm -rf "$stage"
