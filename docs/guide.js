'use strict';
// Each pair is [简体中文, English]. Rendered as plain text, also works over file://.
window.XiaoYunGuide = [
 [
  ['我第一次打开，该怎么玩？','Where do I start?'],
  ['解压电脑端，Mac 打开「Codex 状态灯.app」，Windows 打开 XiaoYun.exe。用鼠标把小云拖到喜欢的角落，点一下摸头。空闲时按住约一秒再松手，它就打盹了。轻点叫醒。','Unzip the desktop version. Open Codex 状态灯.app on Mac or XiaoYun.exe on Windows. Drag the cloud to a corner and click to pet it. When idle, hold for a second and release for a nap. Click again to wake it.'],
  ['右键小云可以改四档大小、置顶、隐藏文字或开启鼠标穿透。想找回它，在 Mac 菜单栏的「桌面小云」或 Windows 托盘的右键菜单选「回到右下角」。没有 Codex 数据也能开「小剧场」试玩。','Right-click for four sizes, always on top, captions and click-through. To get it back, choose Reset position under Floating pet in the Mac menu bar or in the Windows tray menu. Try a scene works without Codex data.']
 ],
 [
  ['红黄绿灯分别表示什么？','What do the colors mean?'],
  ['蓝色待机，黄色进行中，红色请回 Codex 检查审批，绿色表示一轮正常结束。绿色会保持约一分钟，灰色要看字幕区分断线、中断或出错。紫色代表远程工位牌，真实审批会优先显示。','Blue means idle. Yellow is working. Red asks you to check Codex for an approval. Green lasts about a minute after a normal finish. Gray captions distinguish an error, interruption or disconnection. Purple is a remote sign. Live approvals take priority.'],
  ['小云只读本机 Codex 的状态库和诊断信号，无法代办审批。不同版本可能漏报、误报或延迟，绿色也不保证结果正确。看见「陪伴模式」时，可以先试动画，再检查是否有兼容的本地记录。','XiaoYun reads local Codex status and diagnostic signals. It cannot approve anything. Versions differ and events can be missed, delayed or misclassified. Green does not guarantee a correct result. If you see No data, try a scene and check for a compatible local history.']
 ],
 [
  ['CPU 和内存条显示的是哪台设备？','Whose CPU and RAM are these?'],
  ['显示运行小云的电脑。天蓝色是整机 CPU 忙碌比例，淡紫色是已用物理内存占比的估计值，约每两秒更新一次。它们也包含其他程序的使用量。内存占用率高不一定意味着系统吃紧。横线表示在等有效读数。网页中的百分比为模拟数据。','Both readings are from the computer running XiaoYun. Blue shows recent CPU busy time and purple shows estimated physical memory use across applications. They refresh about every two seconds. High memory use alone does not mean the system is under pressure. A dash means a reading is unavailable. The website uses sample numbers.'],
  ['右键取消「显示主机负载」可停止采集并同步关闭手机读数。手机上点「主机」能单独收起或展开。试灯、远程工位牌或断线时，手机自动隐藏负载。','Uncheck Show host CPU / RAM to stop sampling and remove both readings from the phone. On the phone tap 主机 (Host) to fold or unfold the meter. It hides during demos, remote signs and disconnections.']
 ],
 [
  ['它会喝几杯咖啡？信封怎么收？','Why the coffee and the letters?'],
  ['任务持续到 5 分钟会喝咖啡，15 分钟戴眼镜，30 分钟忙到冒汗，60 分钟继续续杯。桌面端有 14 段可选动作，点击或等 12 秒回到实况。','At 5 minutes the coffee arrives, at 15 the glasses come out, at 30 it breaks a sweat, and at 60 it needs a refill. Choose from 14 desktop scenes. Click or wait 12 seconds to return to live status.'],
  ['正常完成后，空闲的小云会捧着未读信封。点一下签收，桌面和手机各自计数。签收只会清掉那台设备的提示，不会改动 Codex 里的任务。','Once the celebration ends, an idle pet holds up unread mail. Click to acknowledge it. Desktop and phone receipts are separate. Signing clears that device’s reminder and leaves your Codex tasks untouched.']
 ],
 [
  ['怎么连上 Pixel 3？拔线后呢？','How do I pair a Pixel 3 and go wireless?'],
  ['准备 Android SDK Platform-Tools。用数据线连接自己的 Pixel 3，在手机上开启 USB 调试，核对并授权自己的电脑。Mac 选「通过 USB 安装或更新手机端」。Windows 先安装下载的 APK，让 adb.exe 在 PATH 或 Android SDK 的 platform-tools 目录中，再勾选托盘的「连接 Pixel 3」。','Get Android SDK Platform-Tools. Connect your Pixel 3 with a data cable, enable USB debugging and approve only your own computer. On Mac choose Install or update Pixel app via USB. On Windows install the APK, make adb.exe available on PATH or in your Android SDK platform-tools folder, then enable Connect Pixel 3 in the tray.'],
  ['手机解锁并让「Codex 状态灯」留在前台。一次配一台电脑。两端在同一个可互通的私人局域网时，等 USB 配对成功后再拔线，确认状态更新。网络或地址改变时插回 USB 重配。手机界面为中文。','Keep Codex 状态灯 open in the foreground on an unlocked phone. Pair with one computer at a time. Once paired over USB, put both devices on the same reachable private LAN, unplug and check for updates. Reconnect USB if the address changes. The phone UI is in Chinese.'],
  {url:'https://developer.android.com/tools/releases/platform-tools',text:['下载 Android SDK Platform-Tools ↗','Get Android SDK Platform-Tools ↗']}
 ],
 [
  ['怎么让小云看我，或者抓它摸鱼？','Can it follow my face or go fishing?'],
  ['仅限手机。点状态栏里的「看我」，自愿开启眼神跟随或表情互动，试试微笑、歪头和眨单眼。它先看到你，再离开镜头约 30 秒，回来时可能正好撞见它钓鱼。','On the phone, use 看我 (Look at me) to opt in to gaze following or expressions. Try smiling, tilting your head or winking. Once it sees you, step out of view for about 30 seconds and come back to catch it fishing.'],
  ['摄像头默认关闭，画面只在手机内存处理。断连、待审批、远程工位牌或持续约五分钟无人时会关闭。也可以点「试灯」里的「试灯 · 小剧场」，不用相机就能看十段演示。电脑端和网页都不调用摄像头。','The camera is off by default. Frames stay in phone memory. Disconnecting, approvals, a remote sign or about five minutes without a face turn it off. Use 试灯 (Test) → 试灯 · 小剧场 (Theatre) for ten demos without a camera. The website and desktop apps never use a camera.']
 ],
 [
  ['远程加班时，别人怎么找我？','How does the remote desk sign work?'],
  ['在电脑「远程提示」中选择「远程办公中」或「远程加班中」。Mac 还可依据 UU 被控信号自动判断，有可能误判。Windows 版手动切换。手机显示紫色工位牌，到访同事可点「敲门找我」。','Choose Working remotely or Remote overtime in Desk sign. Mac can also infer a UU session from local display activity and may get it wrong. Windows uses manual signs. The phone shows a purple sign with 敲门找我 (Knock).'],
  ['收到敲门后，在 Mac 提示面板或 Windows 托盘选一句固定回复。文字会用中文显示在那台手机上，不会发送到钉钉或其他聊天软件。网页和小剧场的演示不会真的敲门。','Reply from the Mac panel or Windows tray using a preset response. The Chinese text appears on that phone only. No message goes to DingTalk or any chat app. Website and theatre demos never send a real knock.']
 ],
 [
  ['常亮、充电和隐私需要注意什么？','What about brightness, charging and privacy?'],
  ['Pixel 3 按当地时间每天 09:00 调亮、18:30 调暗。手动亮度保持到下个切换点或重启。充电跨过 80% 时会提醒，应用不能切断充电。','The Pixel app brightens at 09:00 and dims at 18:30 local time. A temporary setting lasts until the next switch or restart. Crossing 80% while charging triggers a reminder. The app cannot stop charging.'],
  ['桌面端只读本机的兼容记录。手机接收状态、计数、时长、可选的两项负载百分比和预设工位牌等代码，不传任务正文、命令或回答。网页版展示模拟状态，不连接你的 Codex。','The desktop reads compatible local records. The phone receives status, counts, durations, optional host percentages and predefined sign codes. Prompts, commands and answers stay off the link. This website simulates states without connecting to your Codex.']
 ]
];
