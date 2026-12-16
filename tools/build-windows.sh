#!/bin/bash
# Native Go on the build machine creates the PE resources. The final build targets x64 Windows.
set -euo pipefail
cd "$(dirname "$0")/../windows"
mkdir -p ../dist
test -s frames/atlas.json
resource=icon_windows_amd64.syso
trap 'rm -f "$resource"' EXIT
unset GOOS GOARCH
go mod verify
go run github.com/akavel/rsrc@v0.10.2 -manifest app.manifest -ico cloud.ico -arch amd64 -o "$resource"
export GOOS=windows GOARCH=amd64 CGO_ENABLED=0
go vet ./...
go build -trimpath -buildvcs=false -ldflags="-s -w -H=windowsgui -buildid=" -o ../dist/XiaoYun.exe .
echo "Built dist/XiaoYun.exe (Windows x64)"
