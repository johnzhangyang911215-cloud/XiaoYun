#!/bin/bash
# Produce the optional page animations from the same rig used by both desktops.
set -euo pipefail
cd "$(dirname "$0")/.."
F="${FFMPEG:-ffmpeg}"
mkdir -p docs/media docs/pet
cp web/pet/*.png docs/pet/
cp web/pet.js docs/pet.js
cp screens/story-desk.webp docs/media/desk.webp
for spec in 'fish 10 15' 'coffee 8 16' 'letter 6 12' 'remote 6 16'; do
 read -r action rows fps <<< "$spec"
 "$F" -v error -i "windows/frames/$action.webp" -vf "untile=8x$rows,setpts=N/($fps*TB),scale=246:246:flags=lanczos,format=yuva420p" -fps_mode passthrough -loop 0 -an -c:v libwebp_anim -quality 81 -y "docs/media/$action.webp"
 "$F" -v error -i "windows/frames/$action.webp" -vf "crop=360:360:2160:360,scale=246:246:flags=lanczos" -frames:v 1 -y "docs/media/$action.png"
done
"$F" -v error -i windows/frames/idle.webp -vf "crop=360:360:2160:0,scale=128:128:flags=lanczos" -frames:v 1 -y docs/media/brand.png
if [ -f preview/小云剧场实机试玩.mp4 ];then
 "$F" -v error -i preview/小云剧场实机试玩.mp4 -map 0:v:0 -map_metadata -1 -vf 'scale=1080:540:flags=lanczos,fps=24' -an -c:v libx264 -pix_fmt yuv420p -crf 21 -preset medium -movflags +faststart -y docs/media/pixel.mp4
fi
