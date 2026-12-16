# 构建与验证 / Building XiaoYun 4.0

解压后在项目根目录运行。程序本身不依赖 Node、Go、JDK 或浏览器。完整包在 `docs/downloads/` 提供三个安装文件，源码包保留全部帧图、测试和演示素材。请勿提交本机配对信息、签名文件或构建缓存。

Run commands at the extracted project root. The application does not require a development environment to run. Both distributions include the sprites, tests and local media. Keep signing files, pairings and caches private.

## Windows x64

Windows 10/11 x64 上安装 Go 1.26 或更新版。PowerShell 运行下列命令。  
Use Go 1.26 or newer on Windows 10/11 x64. The GUI uses Win32, a layered window, system SQLite and per-user DPAPI.

```powershell
Push-Location windows
go test -count=1 -v ./...
Pop-Location
.\tools\build-windows.ps1
Expand-Archive -Path .\docs\downloads\XiaoYun-Windows-x64-4.0.zip -DestinationPath .\.build\portable
```

最后一行只用于检验完整发行包。仅源码构建时打开 `dist\XiaoYun.exe`。  
The last command only checks the optional release archive. For a source build, launch `dist\XiaoYun.exe`. Native tests create temporary data and an invisible test window. No phone or real Codex database is needed.

macOS 或 Linux 可交叉编译。SQLite 测试数据需要命令行 `sqlite3`。  
Cross-build on macOS or Linux. Install the `sqlite3` command for the disposable database tests.

```sh
(cd windows && go test -count=1 -v ./...)
tools/build-windows.sh
file dist/XiaoYun.exe
```

Both scripts verify modules, generate the manifest and icon resource with `rsrc@v0.10.2`, vet for Windows, then compile with `CGO_ENABLED=0` and `-trimpath`. No signing certificate is included. Cross-compilation does not exercise an actual Windows desktop. For pairing, use `adb.exe` on PATH or the platform-tools directory under `ANDROID_HOME`, `ANDROID_SDK_ROOT` or `%LOCALAPPDATA%\Android\Sdk`.

## Pixel 3 · Android

Apple 芯片 Mac 可用下列脚本准备本地工具链。准备脚本下载并校验 JDK 17、Android 35 SDK 和构建工具。另需 Python 3、curl、openssl、zip、unzip 和系统命令行工具。  
On Apple silicon, the helper prepares a local JDK 17, platform 35 and Android build-tools 35. Have Python 3, curl, OpenSSL, zip and unzip available. The default cache is `~/Library/Caches/CodexPixelBuild`.

```sh
tools/prepare.sh
tools/build-android.sh
```

其他 macOS 构建机可以自行指定准备好的工具。  
To use an existing toolchain, skip the preparation script and set these to real local paths.

```sh
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
export ANDROID_BUILD_TOOLS="$HOME/Library/Android/sdk/build-tools/35.0.0"
export ANDROID_JAR="$HOME/Library/Android/sdk/platforms/android-35/android.jar"
tools/build-android.sh
```

`tools/prepare-vision.py` verifies the camera dependencies by digest. The final `dist/Pixel3-Codex.apk` targets Pixel 3, uses arm64-v8a models and requires API 28+. The app was exercised on a Pixel 3 running Android 12. The Android UI is Chinese. Do not assume support for other devices. Desktop pairing checks the Pixel 3 identity.

首次构建在项目外创建自己的签名。`SIGN_DIR` 默认为 `~/Library/Application Support/CodexPixelLight/sign`。请自行安全保管，签名不同的安装包不能直接覆盖原应用。不要把签名密钥、密码或配对文件放进仓库。  
The build creates your signing identity outside the repository on first use. Keep it private and backed up. Android updates require the same signer. Building locally does not grant access to the original signing identity. Use a separate test device or application ID for independently signed development builds.

## macOS 13+

在 Mac 上准备 Xcode Command Line Tools。程序包含手机 APK，先构建 Android，或从完整包拷贝已签名的 APK。  
Install Xcode Command Line Tools on macOS. The Mac app embeds the Android package for its USB menu. Build the phone first or copy the signed release APK when available.

```sh
mkdir -p dist
if [ ! -f dist/Pixel3-Codex.apk ]; then
  cp docs/downloads/XiaoYun-Pixel3-4.0.apk dist/Pixel3-Codex.apk
fi
tools/build-mac.sh
lipo -archs "dist/Codex 状态灯.app/Contents/MacOS/CodexLight"
codesign --verify --deep --strict "dist/Codex 状态灯.app"
open "dist/Codex 状态灯.app"
```

`tools/build-mac.sh` builds arm64 and x86_64, joins them with lipo, and ad hoc signs the bundle. It neither notarizes nor installs the app. Local diagnostics are available via `--read-load`, `--read-status` and `--read-link` on the executable. Keep diagnostics local. Use `~/Library/Android/sdk/platform-tools/adb`, `~/.local/bin/adb`, `/opt/homebrew/bin/adb` or `/usr/local/bin/adb` for optional USB pairing.

## 画面与介绍页 / Sprites and page

`web/pet.js` 和 `web/pet/` 是原始移动版动画。`windows/frames/` 含 Mac 和 Windows 共用的透明 WebP 帧图。`docs/` 是静态站点，直接打开 `docs/index.html` 即可。正常构建无需重新渲染。

The checked-in frames are shared by both desktop clients. No Blender or web runtime is required to use them. For changes to character art or animation only, use Node 20+, Chrome and FFmpeg with the WebP, GIF and H.264 encoders.

```sh
mkdir -p .build/webtests
npm install --prefix .build/webtests --ignore-scripts --no-fund --no-audit --save-exact playwright-core@1.51.1
export NODE_PATH="$PWD/.build/webtests/node_modules"
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
node tools/make-floats.js
tools/site-media.sh
node tools/banner.js
python3 tools/demo.py
```

Override `CHROME` or `FFMPEG` for other paths. The two release captures `docs/media/host-device.png` and `docs/media/pixel.mp4` are checked in. The movie is re-encoded only when a local master is present. Rebuild both desktop packages after changing frames, and rebuild the APK after changing `web/`. `art/model.py` preserves the Blender source for the original artwork.

## 测试与打包 / Verification and distribution

先构建 Android、Mac 和 Windows。Mac 测试需要 Python 3、Chrome、Node、JDK 17 和 Swift。首次运行会在 `.build/webtests` 安装固定版本的 Playwright Core。  
Build all three targets first. On Mac, the checks exercise synthetic local databases, the native pet, brightness, paired-state UI, camera controls with fixtures, layouts, the English and Chinese introduction and APK integrity.

```sh
tools/check.sh
(cd windows && go test -count=1 ./... && go vet ./...)
tools/package.sh
(cd docs/downloads && shasum -a 256 -c SHA256SUMS)
(cd dist && shasum -a 256 -c XiaoYun-4.0-SHA256SUMS)
```

`tools/package.sh` only reads the current built artifacts. It regenerates `docs/downloads/`, writes the full and source ZIPs in `dist/`, then reopens the archives to verify checksums, safe paths and signatures. Run it from a working copy after building. No publishing or external messaging is performed.

`tools/check-vision-device.sh` is an optional separate physical-device test that installs a temporary probe app and uses a pinned public test photo. Read the script before running it with your own authorized test device. It is not part of normal builds.
