# 给 Copilot 和维护者 / Handoff

## 可以直接复制给 Copilot

> 请接手 XiaoYun 4.0。先阅读 README.md、BUILD.md 和 .github/copilot-instructions.md。Mac 和 Pixel 3 已经实测，Windows x64 已交叉编译。请优先在 Windows 10/11 x64 的真实桌面环境运行 windows 模块的 go test -count=1 -v ./...，再用 tools/build-windows.ps1 构建。按下面的验收清单验证托盘、透明悬浮窗、主机负载、实况和手机配对。用临时数据测试审批，不要操作真实审批。修复发现的问题并补充测试，保持中英文介绍一致。把已通过、未通过和没有条件测试的项目分开列出。

> Take over XiaoYun 4.0. Read README.md, BUILD.md and .github/copilot-instructions.md. Prioritize a native Windows 10/11 x64 check. Run go test -count=1 -v ./... in windows, build with tools/build-windows.ps1 and follow the acceptance list below. Use disposable fixtures for approvals. Fix any issues with focused tests. Keep both languages in sync and report verified, failed and untested items separately.

## 这份包里有什么 / Package map

- 完整包 `XiaoYun-4.0-Share.zip` 内的 `XiaoYun/` 就是仓库根目录。主页是 `docs/index.html`，根目录 `index.html` 会跳转过去。三个发行文件和校验值都在 `docs/downloads/`。
- `XiaoYun-4.0-Copilot.zip` 适合本地解压后用编辑器打开项目，包含源码、素材、测试和可离线运行的介绍页，不含安装文件。完整包也可以直接作为 Copilot 工作区。
- Extract the archive and open the inner `XiaoYun` folder in your editor. The full package contains desktop ZIPs and a phone APK. The source edition keeps the same assets, tests and site with build links in place of downloads.

## 验收范围 / Verification scope

| 项目 / Area | 已验证 / Verified | 还需验证 / Open checks |
| --- | --- | --- |
| Mac | Apple 芯片实机，通用包，Intel 翻译运行诊断，读数与动画测试 / Apple silicon, universal bundle, translated Intel diagnostics, counters and sprites | 原生 Intel 硬件和其他显示器 / Native Intel hardware and additional displays |
| Pixel 3 | Android 12 实机，4.0 覆盖安装，USB 与加密 Wi-Fi 负载刷新 / Android 12, 4.0 in-place update, live USB and encrypted Wi-Fi CPU and RAM | 不同路由器和老版本 WebView / Other networks and older WebViews |
| Windows | x64 EXE 与原生测试程序交叉编译，静态检查，跨平台逻辑和竞态测试 / Cross-built app and tests, vet, shared logic and race tests | Windows 系统调用、托盘、DPI、USB 和配对实测 / Native APIs, tray, DPI, USB and pairing on Windows |
| 介绍页 / Site | Chrome 中英文、26 个布局、五种状态、14 段动作、实机录像、离线资源 / Chrome, both languages, 26 layouts, five states, 14 scenes, local video and offline assets | 发布后的实际域名 / Eventual published URL |

## Windows 重点检查 / Windows acceptance

1. 从 PowerShell 执行 [BUILD.md](BUILD.md) 的 Windows 步骤。确认 `TestWin32HostAndDPAPI`、`TestWinSQLite`、`TestNativeHiddenLayer` 通过。  
   Run the Windows steps in BUILD.md. Confirm these native tests pass. They use temporary data and an invisible layered window.
2. 普通账户启动，检查透明边缘、文字、托盘、右键和四档大小。切换 100%、150%、200% 缩放，跨屏拖动，隐藏、穿透、重启后从托盘找回。  
   Use a standard account. Check transparency, captions, tray, sizes and mixed-DPI dragging. Recover from hide and click-through and relaunch.
3. 在空的临时 `CODEX_HOME` 下应进入陪伴模式。测试空闲摸头、长按打盹、全部试玩、返回实况。恢复自己的正常路径后再检查兼容记录。  
   With an empty temporary CODEX_HOME, check No data, pat, nap, scenes and return to live. Restore your normal environment before checking compatible local records.
4. 对比任务管理器的整机负载趋势，允许采样间隔和算法差异。关闭主机负载，确认手机同步收起。  
   Compare trends against Task Manager, allowing for different sampling intervals. Turn off host readings and verify the phone hides them.
5. 在自己的 Pixel 3 安装同签名 APK，先关闭另一台电脑的连接，然后 USB 配对、拔线、重连。检查手动工位牌、敲门、回复和掉线清空。  
   With your authorized phone and matching APK, stop the other desktop link. Test USB pairing, unplugging, reconnecting, manual signs, knocks, replies and stale-state removal.

## 放到 GitHub / Sharing

推荐用 GitHub Desktop 或 Git 上传内层文件夹。如果只想用网页，可以按下表分三次拖入同一个仓库，保留目录结构。每批少于 100 个文件，每个文件小于 25 MiB，符合 [GitHub 网页上传限制](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)。上传结束后检查隐藏文件也已纳入。  
Use GitHub Desktop or Git for the whole inner folder. For browser uploads, the three groups below keep each batch under 100 files and each file below 25 MiB. Preserve the folder structure and verify dotfiles after upload.

| 批次 / Batch | 仓库根目录下的内容 / Items at the repository root |
| --- | --- |
| 1 | 根目录文件 / top-level files, `.github/`, `docs/`, `screens/` |
| 2 | `mac/`, `windows/`, `android/`, `art/`, `licenses/` |
| 3 | `web/`, `tools/`, `tests/` |

1. 解压完整包，把内层 `XiaoYun` 文件夹作为仓库根目录，包含隐藏的 `.github`、`.gitattributes`、`.gitignore` 和 `docs/.nojekyll`。发布前检查暂存文件。  
   Use the full archive’s inner folder as the repository root, include dotfiles and review the staged list. GitHub Desktop or Git can preserve the folder structure. The prepared [Copilot repository instructions](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) live under `.github/`.
2. 在仓库的 Settings → Pages 选择 Deploy from a branch，分支选实际主分支，目录选 `/docs`，保存。可将生成的网址加入仓库简介。  
   Pick your main branch and `/docs` as the [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). Append `?lang=en` or `?lang=zh` to open a specific language.
3. 建议发布前先在 Windows 完成清单。Mac 包未公证，Windows 程序未签名。发布前由项目所有者自己决定是否授权再分发、修改和商用。  
   Finish the native Windows check before broad distribution. Mac is ad hoc signed and Windows is unsigned. The owner still needs to select any intended license for the project. No account, remote repository or publishing workflow is preconfigured.

位置、计数和阅读状态留在各自设备上。Mac 的主机内存估计采用匿名页减可清除页，加上有线页和压缩器实际占用页。Windows 使用 [系统计时](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getsystemtimes)和 [物理内存负载](https://learn.microsoft.com/en-us/windows/win32/api/sysinfoapi/ns-sysinfoapi-memorystatusex)。超过 64 个逻辑处理器时，CPU 读数受当前处理器组限制。  
Settings, counters and receipts stay local. Mac estimates used physical memory from non-purgeable anonymous, wired and resident compressor pages. Windows uses GetSystemTimes and GlobalMemoryStatusEx. Beyond 64 logical processors, the CPU result covers the calling thread’s primary processor group. See [Apple’s explanation of memory pressure](https://support.apple.com/guide/activity-monitor/view-memory-usage-actmntr1004/mac) for the distinction between capacity and pressure.
