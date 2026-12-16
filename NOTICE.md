# 组件说明 / Third-party notices

小云的角色、表情、道具和动画由本项目的模型及动画脚本生成。桌面客户端随包携带帧图，无需浏览器运行。  
The pet artwork and animation come from this project’s model and motion scripts. Desktop apps use packaged frame sheets.

- **Windows** uses the Go standard library, `golang.org/x/image` v0.35.0 for decoding and scaling, and `golang.org/x/sys` v0.39.0 for Win32 APIs. The [licenses](licenses/) directory includes their notices. `github.com/akavel/rsrc` v0.10.2 embeds the icon and manifest during builds. The Windows ZIP includes the notices. SQLite comes from Windows.
- **Android** uses the on-device face components listed in [THIRD_PARTY.md](THIRD_PARTY.md). The APK carries the Apache 2.0 text, attribution and runtime notices in `assets/licenses/`. Test portraits do not ship.
- **macOS** uses AppKit, ImageIO, IOKit, CryptoKit and system SQLite. The embedded APK carries the same phone notices.
- **Development** uses Blender, Chrome, Playwright, FFmpeg and native build tools. These development programs are not included in the release.

第三方组件按各自许可证使用。项目本身尚未指定开源许可证。  
Third-party licenses apply to their respective components. A license for the project itself has not been selected.
