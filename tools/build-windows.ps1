# Run from PowerShell with a Go 1.26+ installation. There are no runtime downloads.
$ErrorActionPreference = 'Stop'
$oldOS, $oldArch, $oldCGO = $env:GOOS, $env:GOARCH, $env:CGO_ENABLED
Push-Location (Join-Path $PSScriptRoot '..\windows')
try {
    New-Item -ItemType Directory -Force '..\dist' | Out-Null
    if (-not (Test-Path 'frames\atlas.json')) { throw 'Missing sprite sheets. See BUILD.md.' }
    $env:GOOS = $null
    $env:GOARCH = $null
    go mod verify
    if ($LASTEXITCODE) { throw 'Dependency verification failed.' }
    go run github.com/akavel/rsrc@v0.10.2 -manifest app.manifest -ico cloud.ico -arch amd64 -o icon_windows_amd64.syso
    if ($LASTEXITCODE) { throw 'Resource creation failed.' }
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    $env:CGO_ENABLED = '0'
    go vet ./...
    if ($LASTEXITCODE) { throw 'go vet failed.' }
    go build -trimpath -buildvcs=false -ldflags='-s -w -H=windowsgui -buildid=' -o '..\dist\XiaoYun.exe' .
    if ($LASTEXITCODE) { throw 'Compilation failed.' }
    Write-Output 'Built dist\XiaoYun.exe (Windows x64)'
} finally {
    Remove-Item -ErrorAction SilentlyContinue 'icon_windows_amd64.syso'
    $env:GOOS = $oldOS
    $env:GOARCH = $oldArch
    $env:CGO_ENABLED = $oldCGO
    Pop-Location
}
