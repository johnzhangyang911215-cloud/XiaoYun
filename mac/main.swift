import Foundation
import AppKit
import Darwin

private let home=FileManager.default.homeDirectoryForCurrentUser
private let dataHome=ProcessInfo.processInfo.environment["CODEX_HOME"].map{ URL(fileURLWithPath:$0) } ?? home.appendingPathComponent(".codex")
private let storage=Pairing.location
private let cache=home.appendingPathComponent("Library/Caches/CodexPixelLight",isDirectory:true)
private let settings=UserDefaults.standard
settings.register(defaults:["mode":0,"linger":60,"cloudLoad":true])
if CommandLine.arguments.contains("--read-load") {
    var load=HostUsage()
    _=load.read()
    Thread.sleep(forTimeInterval:2.05)
    let result=load.read()
    guard let cpu=result.cpu,let ram=result.ram else{exit(1)}
    print("CPU \(cpu)%  RAM \(ram)%")
    exit(0)
}
if CommandLine.arguments.contains("--read-remote") {
    print(UUSignal.read().rawValue)
    exit(0)
}
if CommandLine.arguments.contains("--read-status") {
    let m=Monitor(home:dataHome)
    let state=m.sample(linger:settings.integer(forKey:"linger"))
    print(String(decoding:state.wire,as:UTF8.self))
    exit(state.state == .unknown ? 1:0)
}
if CommandLine.arguments.contains("--read-link") {
    let f=cache.appendingPathComponent("link.json")
    guard let text=try? String(contentsOf:f,encoding:.utf8) else {exit(1)}
    print(text);exit(0)
}

func tint(_ state:LampState) -> NSColor {
    switch state {
    case .running: return NSColor(srgbRed:1,green:0.77,blue:0.03,alpha:1)
    case .approval: return NSColor(srgbRed:1,green:0.28,blue:0.28,alpha:1)
    case .done: return NSColor(srgbRed:0.12,green:0.88,blue:0.55,alpha:1)
    case .idle: return NSColor(srgbRed:0.60,green:0.66,blue:1,alpha:1)
    default: return NSColor.secondaryLabelColor
    }
}
func miniature(_ state:LampState,linked:Bool,signConfirmed:Bool=false) -> NSImage {
    NSImage(size:NSSize(width:25,height:20),flipped:false){ _ in
        let col=linked ? tint(state) : NSColor.lightGray
        let background=NSBezierPath(roundedRect:NSRect(x:1,y:1,width:23,height:18),xRadius:6,yRadius:6)
        col.setFill();background.fill()
        NSColor(calibratedWhite:0.05,alpha:0.93).setStroke()
        let path=NSBezierPath();path.lineCapStyle = .round;path.lineJoinStyle = .round;path.lineWidth=2.05
        if !linked || state == .failed || state == .interrupted || state == .unknown {
            path.move(to:.init(x:8,y:10));path.line(to:.init(x:17,y:10))
        } else if state == .idle {
            for x in [9,16] {path.move(to:.init(x:x,y:13));path.line(to:.init(x:x,y:11))}
            path.move(to:.init(x:9,y:7.7));path.curve(to:.init(x:16,y:7.7),controlPoint1:.init(x:11,y:5),controlPoint2:.init(x:14,y:5))
        } else if state == .done {
            path.move(to:.init(x:7,y:10));path.line(to:.init(x:11,y:6.6));path.line(to:.init(x:18,y:14))
        } else if state == .approval {
            path.lineWidth=2.7;path.move(to:.init(x:12.5,y:14.5));path.line(to:.init(x:12.5,y:9.4));path.move(to:.init(x:12.5,y:5.6));path.line(to:.init(x:12.5,y:5.7))
        } else {
            path.move(to:.init(x:6.8,y:14));path.line(to:.init(x:10,y:10));path.line(to:.init(x:6.8,y:6));path.move(to:.init(x:13.5,y:6));path.line(to:.init(x:18.5,y:6))
        }
        path.stroke()
        if signConfirmed {
            let dot=NSBezierPath(ovalIn:NSRect(x:17,y:12,width:7,height:7))
            NSColor(srgbRed:0.73,green:0.40,blue:1,alpha:1).setFill()
            dot.fill();dot.lineWidth=1.4;dot.stroke()
        }
        return true
    }
}

final class Agent:NSObject,NSApplicationDelegate {
    private var cloud:FloatingPet?
    private var icon:NSStatusItem!
    private let menu=NSMenu()
    private var headline=NSMenuItem(),status=NSMenuItem(),power=NSMenuItem(),note=NSMenuItem()
    private var modes=[NSMenuItem](),lengths=[NSMenuItem]()
    private var greet=NSMenuItem()
    private var remoteMenu=NSMenuItem(), remoteHint=NSMenuItem()
    private var signModes=[NSMenuItem](), signTitles=[NSMenuItem]()
    private var signs=SignController()
    private var doorbell=Doorbell()
    private var announced:String?
    private var doorItem=NSMenuItem()
    private lazy var knockPanel=KnockPanel(icon:NSApp.applicationIconImage)
    private var wins=max(0,min(2147483647,settings.integer(forKey:"completedCount")))
    private var signTitle:DeskSign { DeskSign(rawValue:settings.string(forKey:"signTitle") ?? "") ?? .overtime }
    private let queue=DispatchQueue(label:"cn.desk.codexlight.io",qos:.utility)
    private let monitor=Monitor(home:dataHome)
    private var usage=HostUsage()
    private let link=try? Link()
    private var timer:DispatchSourceTimer?
    private var lastState:LampState?, lastLink:Bool?, lastConfirmation:Bool?
    private var previousWrite="", lastWrite=Date.distantPast
    private var stopping=false
    private var operationHint=""
    private var hintUntil=Date.distantPast
    private var activity:NSObjectProtocol?
    private func item(_ label:String, _ action:Selector?=nil, tag:Int=0, in container:NSMenu?=nil) -> NSMenuItem {
        let button=NSMenuItem(title:label,action:action,keyEquivalent:"")
        button.target=self;button.tag=tag
        if action==nil {button.isEnabled=false}
        (container ?? menu).addItem(button)
        return button
    }
    func applicationDidFinishLaunching(_ notification:Notification) {
        activity=ProcessInfo.processInfo.beginActivity(options:.userInitiatedAllowingIdleSystemSleep, reason:"同步 Pixel 3 状态灯")
        icon=NSStatusBar.system.statusItem(withLength:29)
        icon.button?.image=miniature(.idle,linked:false)
        icon.button?.toolTip=ui("小云 · Codex 状态灯","XiaoYun · Codex status")
        menu.autoenablesItems=false
        headline=item(ui("Codex 状态灯","Codex status"))
        status=item(ui("正在连接 Pixel 3…","Looking for a Pixel 3…"))
        power=item(ui("正在获取电量…","Checking battery…"))
        note=item("");note.isHidden=true
        if let dir=Bundle.main.resourceURL,let pet=FloatingPet(root:dir.appendingPathComponent("frames")){
            cloud=pet
            let floating=item(ui("桌面小云","Floating pet"))
            floating.submenu=pet.makeMenu();floating.isEnabled=true
        }
        doorItem=item(ui("工位有人找你，点此回复","Someone knocked · Reply"),#selector(reopenKnock))
        doorItem.isHidden=true
        menu.addItem(.separator())
        greet=item(ui("摸摸小云","Pet XiaoYun"),#selector(patCloud))
        greet.isEnabled=false
        let remote=NSMenu(title:"远程提示")
        remote.autoenablesItems=false
        remoteHint=item("正在查询 UU 被控状态…",in:remote)
        remote.addItem(.separator())
        for mode in SignMode.allCases {
            signModes.append(item(ui(mode.label,["Follow UU on this Mac","Show for 1 hour","Always show","Off"][mode.rawValue]),#selector(selectSignMode(_:)),tag:mode.rawValue,in:remote))
        }
        remote.addItem(.separator())
        for (i,sign) in DeskSign.allCases.enumerated(){
            signTitles.append(item(ui(sign.title,i==0 ? "Remote overtime" : "Working remotely"),#selector(selectSignTitle(_:)),tag:i,in:remote))
        }
        remoteMenu=item(ui("远程提示","Desk sign"))
        remoteMenu.submenu=remote
        remoteMenu.isEnabled=true
        let types=NSMenu(title:"连接方式")
        types.autoenablesItems=false
        for (i,label) in ["USB 优先，拔线转 Wi-Fi","仅 Wi-Fi","仅 USB"].enumerated() {
            modes.append(item(ui(label,["USB first, then Wi-Fi","Wi-Fi only","USB only"][i]),#selector(selectMode(_:)),tag:i,in:types))
        }
        item(ui("连接方式","Phone connection")).submenu=types
        menu.items.last?.isEnabled=true
        let times=NSMenu(title:"绿灯时长")
        times.autoenablesItems=false
        for (sec,label) in [(30,"30 秒"),(60,"1 分钟"),(120,"2 分钟"),(300,"5 分钟"),(900,"15 分钟")] {
            lengths.append(item(ui(label,sec<60 ? "30 sec" : "\(sec/60) min"),#selector(selectTime(_:)),tag:sec,in:times))
        }
        item(ui("绿灯时长","Show green for")).submenu=times
        menu.items.last?.isEnabled=true
        _=item(ui("重新连接","Reconnect phone"),#selector(reconnect))
        _=item(ui("在 Pixel 3 上打开","Open on Pixel 3"),#selector(launchPhone(_:)),tag:0)
        _=item(ui("通过 USB 安装或更新手机端","Install or update Pixel app via USB"),#selector(launchPhone(_:)),tag:1)
        menu.addItem(.separator())
        _=item(ui("使用说明","Help"),#selector(help))
        item(ui("退出状态灯","Quit XiaoYun"),#selector(quit)).keyEquivalent="q"
        icon.menu=menu
        checkmarks()
        try? FileManager.default.createDirectory(at:cache,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        let clock=DispatchSource.makeTimerSource(queue:queue)
        clock.schedule(deadline:.now(),repeating:.milliseconds(1150),leeway:.milliseconds(80))
        clock.setEventHandler{[weak self] in self?.pulse()}
        timer=clock;clock.resume()
    }
    private func checkmarks(){
        for b in modes{b.state=b.tag==settings.integer(forKey:"mode") ? .on : .off}
        for b in lengths{b.state=b.tag==settings.integer(forKey:"linger") ? .on : .off}
        let mode=SignMode.current(settings,at:Date()), title=signTitle
        for b in signModes {b.state=b.tag==mode.rawValue ? .on : .off}
        for b in signTitles {b.state=DeskSign.allCases[b.tag]==title ? .on : .off}
    }
    @objc func selectSignMode(_ sender:NSMenuItem){
        if sender.tag == SignMode.hour.rawValue {
            settings.set(Date().addingTimeInterval(3600).timeIntervalSince1970,forKey:"signUntil")
        } else {
            settings.removeObject(forKey:"signUntil")
        }
        settings.set(sender.tag,forKey:"signMode")
        checkmarks()
        queue.async{self.pulse()}
    }
    @objc func selectSignTitle(_ sender:NSMenuItem){
        settings.set(DeskSign.allCases[sender.tag].rawValue,forKey:"signTitle")
        checkmarks()
        queue.async{self.pulse()}
    }
    @objc func selectMode(_ sender:NSMenuItem){settings.set(sender.tag,forKey:"mode");checkmarks();reconnect()}
    @objc func selectTime(_ sender:NSMenuItem){settings.set(sender.tag,forKey:"linger");checkmarks()}
    @objc func patCloud(){queue.async{self.pulse(pat:true)}}
    @objc func reopenKnock(){
        guard let ticket=announced else{return}
        knockPanel.show{[weak self] answer in
            guard let self=self else {return}
            self.queue.async {
                self.doorbell.answer(answer,ticket:ticket,now:Date().timeIntervalSince1970)
                self.pulse()
            }
        }
    }
    private func updateKnock(_ knock:Knock?){
        guard announced != knock?.ticket else {return}
        announced=knock?.ticket
        doorItem.isHidden=knock==nil
        if knock != nil {reopenKnock()} else {knockPanel.dismiss()}
    }
    @objc func reconnect(){queue.async{self.link?.reset();self.pulse()}}
    @objc func launchPhone(_ sender:NSMenuItem){
        let install=sender.tag==1
        status.title=install ? "正在安装手机端…" : "正在打开手机端…"
        queue.async{
            let message=self.link?.launch(install:install) ?? "无法读取配对信息"
            DispatchQueue.main.async{self.operationHint=message;self.hintUntil=Date().addingTimeInterval(8)}
            self.pulse()
        }
    }
    @objc func help(){
        if let file=Bundle.main.url(forResource:ui("说明","Help"),withExtension:"html") {
            NSWorkspace.shared.open(file)
        }
    }
    @objc func quit(){NSApp.terminate(nil)}
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool{
        icon?.button?.performClick(nil);return true
    }
    private func pulse(pat:Bool=false){
        var sample=monitor.sample(linger:settings.integer(forKey:"linger"))
        (sample.cpu,sample.ram)=usage.read(enabled:settings.bool(forKey:"cloudLoad"))
        let now=Date()
        let mode=SignMode.current(settings,at:now)
        let signal:UUSignal? = mode == .automatic ? UUSignal.read() : nil
        sample.board=signs.resolve(mode:mode,title:signTitle,signal:signal ?? .unavailable,at:now)
        if monitor.newWins>0 {
            wins=min(2147483647,wins+monitor.newWins)
            settings.set(wins,forKey:"completedCount")
        }
        sample.wins=wins
        sample.door=doorbell.frame(for:sample.board,now:now.timeIntervalSince1970)
        if pat && sample.acceptsPat {sample.pat=true}
        let linkState=link?.publish(sample,mode:settings.integer(forKey:"mode")) ?? .waiting("配对记录不可用")
        doorbell.receive(linkState,now:Date().timeIntervalSince1970)
        let knock=doorbell.pending
        let known=monitor.logOK
        let board=sample.board?.rawValue ?? "", uu=signal?.rawValue ?? "manual"
        let confirmed=linkState.confirms(sample.board)
        let stamp="\(sample.state.rawValue) \(sample.count) \(linkState.text) \(linkState.gauge?.level ?? -1) \(linkState.gauge?.plugged ?? -1) \(known) \(board) \(uu) \(confirmed) \(knock != nil)"
        // Only a current local diagnostic summary. No thread IDs, content or history.
        if stamp != previousWrite || now.timeIntervalSince(lastWrite)>30 {
            let fields:[String:Any]=["time":Int(now.timeIntervalSince1970),"state":sample.state.rawValue,
                  "count":sample.count,"link":linkState.text,"battery":linkState.gauge?.text ?? "","approvalTrace":known,
                  "board":board,"uu":uu,"boardConfirmed":confirmed,"knockPending":knock != nil]
            if let json=try? JSONSerialization.data(withJSONObject:fields,options:.sortedKeys){
                try? json.write(to:cache.appendingPathComponent("link.json"),options:.atomic)
            }
            lastWrite=now;previousWrite=stamp
        }
        DispatchQueue.main.async{[weak self] in
            self?.updateKnock(knock)
            self?.render(sample,linkState,known,mode,signal)
        }
    }
    private func render(_ sample:Sample,_ receipt:Receipt,_ known:Bool,_ mode:SignMode,_ signal:UUSignal?){
        if stopping {return}
        cloud?.update(sample)
        let linked=receipt.ok && receipt.visible
        greet.isEnabled=(linked || cloud?.visible == true) && sample.acceptsPat
        checkmarks()
        remoteMenu.title=ui(sample.board.map{"远程提示  ·  "+$0.title} ?? "远程提示",sample.board == nil ? "Desk sign":"Desk sign · On")
        switch mode {
        case .automatic:
            switch signal {
            case .active: remoteHint.title="检测到 UU 被控端保持屏幕常亮"
            case .inactive: remoteHint.title=sample.board == nil ? "未检测到 UU 被控信号" : "等待 UU 重连…"
            default: remoteHint.title="自动检测不可用，可手动显示"
            }
        case .hour:
            let remaining=settings.double(forKey:"signUntil")-Date().timeIntervalSince1970
            remoteHint.title="还有 \(max(1,Int(ceil(remaining/60)))) 分钟恢复自动"
        case .always: remoteHint.title="已手动开启，切回自动可结束"
        case .off: remoteHint.title="远程提示已关闭"
        }
        let confirmed=receipt.confirms(sample.board)
        if lastState != sample.state || lastLink != linked || lastConfirmation != confirmed {
            icon.button?.image=miniature(sample.state,linked:linked,signConfirmed:confirmed)
            lastState=sample.state;lastLink=linked;lastConfirmation=confirmed
        }
        let dur=sample.seconds
        var title="Codex  ·  "+sample.state.text
        if sample.count>1 {title+="  ·  \(sample.count) 个任务"}
        if sample.state == .running {title+=String(format:"  %02d:%02d",dur/60,dur%60)}
        headline.title=title;status.title=receipt.text
        if linked && sample.board != nil {
            status.title += confirmed ? "  ·  手机已确认提示" : "  ·  等待手机确认"
        }
        power.title=receipt.gauge?.text ?? "";power.isHidden=receipt.gauge==nil
        if Date()<hintUntil {note.title=operationHint}
        else if !known {note.title="审批日志不可用，红灯可能漏报"}
        else if sample.state == .unknown {note.title="请检查 Codex 本地数据库权限"}
        else {note.title=""}
        if !chineseUI {
            let labels:[LampState:String]=[.running:"Working",.idle:"Idle",.approval:"Approval",.done:"Done",.offline:"Offline",.unknown:"No local data",.interrupted:"Interrupted",.failed:"Failed"]
            title="Codex  ·  "+(labels[sample.state] ?? "Unknown")
            if sample.count>1{title+="  ×\(sample.count)"}
            if sample.state == .running{title+=String(format:"  %02d:%02d",dur/60,dur%60)}
            headline.title=title
            status.title=linked ? "Pixel 3  ·  "+receipt.mode+(confirmed ? "  ·  Sign confirmed" : "") : (receipt.ok ? "Pixel app in background" : "No phone · Desktop remains active")
            if let gauge=receipt.gauge {power.title=String(format:"Battery %d%%  ·  %.1f °C",gauge.level,Double(gauge.tenths)/10)}
            switch mode {
            case .automatic:remoteHint.title=signal == .active ? "UU display activity detected" : "No active UU signal"
            case .hour:remoteHint.title="Temporary sign enabled"
            case .always:remoteHint.title="Manual sign enabled"
            case .off:remoteHint.title="Desk sign disabled"
            }
            if Date()<hintUntil{note.title=linked ? "Pixel 3 connected" : "Check adb, USB authorization and phone app"}
            else if !known{note.title="Approval signals unavailable"}
            else if sample.state == .unknown{note.title="Companion mode · No compatible local data"}
        }
        note.isHidden=note.title.isEmpty
        icon.button?.toolTip=[title,sample.board?.title ?? "",status.title,power.title].filter{!$0.isEmpty}.joined(separator:"\n")
    }
    func applicationWillTerminate(_ notification:Notification){
        stopping=true; timer?.cancel();cloud?.stop()
        if let a=activity {ProcessInfo.processInfo.endActivity(a)}
        queue.sync {link?.reset()}
        try? FileManager.default.removeItem(at:cache.appendingPathComponent("link.json"))
    }
}
try FileManager.default.createDirectory(at:storage,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
let lockFD=open(storage.appendingPathComponent("menu.lock").path,O_CREAT|O_RDWR|O_CLOEXEC|O_EXLOCK|O_NONBLOCK,0o600)
guard lockFD >= 0 else {exit(0)}
let application=NSApplication.shared
let agent=Agent()
application.setActivationPolicy(.accessory)
application.delegate=agent
application.run()
