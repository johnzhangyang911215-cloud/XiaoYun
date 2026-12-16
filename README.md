# 小云 XiaoYun · Codex 桌面宠物

**🌐 产品介绍 / Website：[中文](https://johnzhangyang911215-cloud.github.io/XiaoYun/?lang=zh) · [English](https://johnzhangyang911215-cloud.github.io/XiaoYun/?lang=en)** · **⬇️ [下载 v4.0.0 / Download](https://github.com/johnzhangyang911215-cloud/XiaoYun/releases/tag/v4.0.0)**

[![Version](https://img.shields.io/badge/version-4.0.0-4f8cff)](https://github.com/johnzhangyang911215-cloud/XiaoYun/releases/tag/v4.0.0)
[![Pre-release](https://img.shields.io/badge/release-pre--release-orange)](https://github.com/johnzhangyang911215-cloud/XiaoYun/releases)
[![macOS 13+](https://img.shields.io/badge/macOS-13%2B%20%C2%B7%20tested-000000?logo=apple)](#40--快速开始--quick-start)
[![Windows x64](https://img.shields.io/badge/Windows-10%2F11%20x64%20%C2%B7%20untested-0078D6)](#40--快速开始--quick-start)
[![Pixel 3](https://img.shields.io/badge/Android-Pixel%203%20%C2%B7%20tested-3DDC84?logo=android&logoColor=white)](#40--快速开始--quick-start)
[![GitHub Pages](https://img.shields.io/badge/site-GitHub%20Pages-222222?logo=github)](https://johnzhangyang911215-cloud.github.io/XiaoYun/)

**不用切回窗口，也能知道 Codex 在忙、等你审批，还是已经跑完。**  
A little floating cloud that types while Codex works, calls you back for approvals, and throws confetti when a turn finishes.

![小云的四种状态 · Idle, working, awaiting approval and done](docs/media/states.gif)

## 特色 / Highlights

- 🌤️ **五种状态一眼看懂**：待机、工作中、待审批、已完成、远程，颜色和动作随 Codex 状态变化。Five color-coded states follow Codex at a glance.
- 🎭 **14 段互动动作**：摸头、打盹、喝咖啡、戴眼镜、冒汗、偷偷钓鱼、收信……Fourteen playful scenes, from naps to fishing.
- 📊 **主机负载**：整机 CPU 与内存约两秒刷新，可随时关闭。Optional host CPU and RAM readings.
- 📱 **Pixel 3 工位牌**：USB 配对后经加密 Wi-Fi 同步，访客可敲门。A paired Pixel 3 becomes a desk sign.
- 🔒 **本地只读**：不上传任务正文、命令或文件，也不会替你审批。Local, read-only, and never approves anything.

[中文玩法](#中文玩法) · [English guide](#english-guide) · [Pixel 3 实机演示 / Video](docs/media/pixel.mp4) · [Build](BUILD.md) · [Copilot](HANDOFF.md)

## 4.0 · 快速开始 / Quick start

**想先玩一圈？** 解压后双击 [index.html](index.html)。点小云、切换五种状态，或进「小剧场」抓它摸鱼。网页全部使用本地素材和模拟数据，不连接相机或 Codex。

**Try it first.** Extract the folder and open [index.html](index.html) in a browser. Select **EN** for English. Try five states, 14 scenes, and a silent 37-second Pixel recording. The page works offline with sample data and no camera access.

<!-- release:start -->
| 平台 / Platform | 下载 / Download | 打开方式 / Launch | 验证 / Tested |
| --- | --- | --- | --- |
| macOS 13+ · Apple silicon / Intel | [Mac ZIP](https://github.com/johnzhangyang911215-cloud/XiaoYun/releases/download/v4.0.0/XiaoYun-macOS-4.0.zip) · [本地 / offline](docs/downloads/XiaoYun-macOS-4.0.zip) | 解压后打开 `Codex 状态灯.app` · Open the extracted app | ✅ 实机 / On device |
| Windows 10/11 · x64 | [Windows ZIP](https://github.com/johnzhangyang911215-cloud/XiaoYun/releases/download/v4.0.0/XiaoYun-Windows-x64-4.0.zip) · [本地 / offline](docs/downloads/XiaoYun-Windows-x64-4.0.zip) | 解压后运行 `XiaoYun.exe` · Run the extracted executable | ⚠️ 待真机验证 / Not yet tested on Windows |
| Google Pixel 3 · Android | [Pixel APK](https://github.com/johnzhangyang911215-cloud/XiaoYun/releases/download/v4.0.0/XiaoYun-Pixel3-4.0.apk) · [本地 / offline](docs/downloads/XiaoYun-Pixel3-4.0.apk) | 安装并打开「Codex 状态灯」· Open the app, then pair | ✅ 实机 / On device |

[校验值 / SHA-256](https://github.com/johnzhangyang911215-cloud/XiaoYun/releases/download/v4.0.0/SHA256SUMS) · Mac 为本地签名，未经 Apple 公证。Windows 尚未签名，待 Windows 实机验收。安装前核对来源，或自行从源码构建。  
The Mac app is ad hoc signed and has not been notarized. The Windows build is unsigned and awaits a native Windows check. Verify provenance before running or build from source.
<!-- release:end -->

## 中文玩法

**只用电脑就能养。** 打开桌面版，拖到顺手的位置。点一下摸头，待机时按住约一秒松手让它打盹，再点一下叫醒。右键选大小、置顶、状态文字、主机负载、鼠标穿透或「小剧场」。如果藏起来或点不动，去 Mac 菜单栏的「桌面小云」或 Windows 托盘右键菜单，选「回到右下角」。

| 看到什么 | 代表什么 |
| --- | --- |
| 蓝色挥手 | 待机。缺少兼容的本地记录时会显示「陪伴模式」，仍可试玩 |
| 黄色敲键盘 | 工作中。5 分钟喝咖啡，15 分钟戴眼镜，30 分钟冒汗，60 分钟续杯 |
| 红色感叹号 | 请回 Codex 检查审批。小云无法替你批准操作 |
| 绿色撒花 | 一轮正常结束，默认显示约一分钟。空闲后点信封签收，手机和桌面各自计数 |
| 灰色和文字 | 区分出错、中断和失联 |
| 紫色耳机 | 远程办公或加班。手机可作为工位牌，来访者点「敲门找我」，电脑选一句固定回复 |

**看电脑负载。** 天蓝色 CPU 和紫色 RAM 约每两秒刷新一次，分别显示整机忙碌时间占比和已用物理内存的估计比例。数字包含其他程序，内存高占用本身不等于系统吃紧。右键关闭「显示主机负载」会停止采集及同步，横线表示没有有效读数。手机点「主机」可单独折叠。试灯、工位牌或断开连接时，手机会隐藏读数。

![Pixel 3 真机，任务计时和主机负载 · Actual Pixel 3 with host CPU and RAM](docs/media/host-device.png)

**配对 Pixel 3。** 电脑准备 [Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools)。用数据线连接手机，开启 USB 调试，只授权自己的电脑。Mac 可从菜单栏选「通过 USB 安装或更新手机端」。Windows 需先装 APK，确保电脑可以找到 `adb.exe`，再勾选托盘的「连接 Pixel 3」。手机解锁并把应用留在前台，每次与一台电脑配对。首次 USB 配对成功后，两台设备在同一个可互通的私人局域网即可拔线。换网或换电脑时用 USB 重配。

**手机彩蛋。** 点状态文字，选「看我」开启眼神跟随或表情互动。让小云看到你，再离开约 30 秒，回来抓它钓鱼。也可以点「试灯」→「试灯 · 小剧场」，不用相机试玩十幕。亮度每天按手机当地时间 09:00 调亮、18:30 调暗。充电跨过 80% 会提醒，应用不能切断充电。

**远程工位牌。** 电脑菜单打开「远程提示」。Mac 还可根据本机 UU 被控信号自动判断，Windows 手动切换。手机显示紫色工位牌，保留任务状态小灯。敲门回复只显示在手机，不会给聊天软件发送消息。详细操作见 [图文说明](说明.html)。

## English guide

**Desktop only is fine.** Drag the cloud anywhere, click to pet it, or hold an idle cloud for a second and release to put it to sleep. Click to wake it. Right-click for four sizes, pinning, captions, CPU / RAM, click-through and **Try a scene**. To recover a hidden or click-through pet, use **Reset position** under **Floating pet** in the Mac menu bar or in the Windows tray menu.

| Look | Meaning |
| --- | --- |
| Blue wave | Idle. **No data** means the pet has no compatible local records. Scenes still work. |
| Yellow keyboard | Working. Look for coffee at 5 minutes, glasses at 15, sweat at 30 and refills at 60. |
| Red exclamation mark | Check Codex for an approval. The pet cannot approve anything. |
| Green confetti | A normal finish. Green lasts about a minute by default. Click the idle envelope to clear that device’s reminder. |
| Gray caption | An error, interruption or lost connection. |
| Purple headphones | Working remotely. A visitor can knock on the phone and receive a preset reply. |

**Watch your computer.** Blue shows recent CPU busy time and purple shows estimated physical memory use across applications. Readings refresh roughly every two seconds. Memory use alone does not measure memory pressure. A dash means a reading is unavailable. Uncheck **Show host CPU / RAM** to stop sampling and sharing. Tap **主机** (Host) to fold the phone display. Phone readings hide during demos, desk signs and disconnections.

**Pair a Pixel 3.** Install [Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools). Connect by data cable, enable USB debugging and approve your own computer. On Mac choose **Install or update Pixel app via USB**. On Windows install the APK, make `adb.exe` available and enable **Connect Pixel 3** in the tray. Leave the phone unlocked with the app in front. Pair with one computer at a time. After USB pairing, both devices can stay on the same reachable private LAN without a cable. Reconnect USB after network or computer changes.

**Play on the phone.** The phone UI is in Chinese. Tap the status, then **看我** (Look at me) for optional gaze or expression mode. Once the pet sees you, step away for about 30 seconds and come back to catch it fishing. **试灯** (Test) → **试灯 · 小剧场** (Theatre) previews ten scenes without a camera. The phone brightens at 09:00 and dims at 18:30 local time. Crossing 80% while charging produces a reminder only. The app cannot stop charging.

**Set a desk sign.** Use **Desk sign** on either computer. Mac can infer UU activity from a local signal and Windows uses manual signs. A visitor taps **敲门找我** (Knock). Reply from the Mac panel or Windows tray. Replies only appear on that phone, in Chinese. See the [illustrated English guide](Help.html).

## 隐私与限制 / Privacy and limits

- 桌面端只读本机兼容的 Codex 状态库和诊断信号。版本差异可能造成延迟、漏报或误报。绿色只表示该轮正常结束，结果仍需自行核实。
- Both desktops read local Codex status and diagnostic signals. Database formats vary. Approvals can be delayed, missed or misclassified. A green light does not certify the result.
- 传给手机的只有状态、计数、时长、可选负载数字和固定交互代码。Wi‑Fi 使用 USB 配对后的加密连接。任务正文、命令、文件及回答不会传到手机。
- The phone receives status, counts, duration, optional load percentages and fixed interaction codes. Wi-Fi uses an encrypted link established over USB. No prompts, commands, files or answers go to the phone.
- 摄像头仅限手机自愿开启，画面只在手机内存处理。后台、断线、待审批、远程工位牌或约五分钟无人时会关闭。
- Camera access is opt-in on the phone only. Frames stay in memory there. Backgrounding, losing connection, a pending approval, a desk sign or about five minutes without a face disables it.

[构建与验证 / Build and test](BUILD.md) · [交接与发布 / Handoff and sharing](HANDOFF.md) · [第三方组件 / Third-party notices](NOTICE.md)

独立社区项目，与 OpenAI 无隶属关系。  
An independent community project. Not affiliated with OpenAI.
