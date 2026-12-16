import AppKit
import ImageIO

let chineseUI = Locale.preferredLanguages.first?.lowercased().hasPrefix("zh") ?? false
func ui(_ zh:String,_ en:String)->String { chineseUI ? zh : en }

/// One independently decodable WebP sheet per action. A frame never contains desktop pixels.
final class CloudFrames {
    struct Clip:Decodable {
        let n:Int, fps:Int
        let start:Int
        enum CodingKeys:String,CodingKey {case n,fps,start="repeat"}
        func index(at elapsed:Double)->Int {
            let i=Int(max(0,elapsed)*Double(fps))
            return i<n ? i : start+(i-n)%(n-start)
        }
    }
    struct Atlas:Decodable { let side:Int,cols:Int,clips:[String:Clip] }
    let atlas:Atlas
    private let root:URL
    private var image:CGImage?
    private var loaded=""
    init?(_ url:URL){
        guard let data=try? Data(contentsOf:url.appendingPathComponent("atlas.json")),
              let meta=try? JSONDecoder().decode(Atlas.self,from:data),
              (1...1024).contains(meta.side),(1...16).contains(meta.cols),meta.clips["idle"] != nil,
              meta.clips.values.allSatisfy({(1...1000).contains($0.n) && (1...60).contains($0.fps) && (0..<$0.n).contains($0.start)})
        else{return nil}
        atlas=meta;root=url
    }
    func frame(_ name:String, _ i:Int)->CGImage? {
        guard let clip=atlas.clips[name],(0..<clip.n).contains(i) else{return nil}
        if name != loaded {
            let url=root.appendingPathComponent(name+".webp")
            guard let source=CGImageSourceCreateWithURL(url as CFURL,nil),
                  let sheet=CGImageSourceCreateImageAtIndex(source,0,[kCGImageSourceShouldCache:false] as CFDictionary),
                  sheet.width==atlas.cols*atlas.side,sheet.height==((clip.n+atlas.cols-1)/atlas.cols)*atlas.side,
                  let space=CGColorSpace(name:CGColorSpace.sRGB),
                  let bitmap=CGContext(data:nil,width:sheet.width,height:sheet.height,bitsPerComponent:8,bytesPerRow:0,
                        space:space,bitmapInfo:CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
            else{return nil}
            // Cropping an ImageIO-backed WebP can re-decode the entire sheet on each paint.
            // Materialize it once; retain just the current animation's native bitmap.
            bitmap.setBlendMode(.copy)
            bitmap.draw(sheet,in:CGRect(x:0,y:0,width:sheet.width,height:sheet.height))
            guard let decoded=bitmap.makeImage() else{return nil}
            loaded=name;image=decoded
        }
        let s=atlas.side
        return image?.cropping(to:CGRect(x:(i%atlas.cols)*s,y:(i/atlas.cols)*s,width:s,height:s))
    }
}

private final class CloudCanvas:NSView {
    weak var owner:FloatingPet?
    private var start=NSPoint.zero, origin=NSPoint.zero, when=0.0
    private var moved=false
    override var isOpaque:Bool{false}
    override func acceptsFirstMouse(for event:NSEvent?)->Bool {true}
    override func draw(_ rect:NSRect){
        guard let owner=owner,let cg=NSGraphicsContext.current?.cgContext else{return}
        cg.clear(bounds)
        owner.draw(in:bounds,context:cg)
    }
    override func mouseDown(with event:NSEvent){
        if event.modifierFlags.contains(.control){rightMouseDown(with:event);return}
        start=NSEvent.mouseLocation;origin=window?.frame.origin ?? .zero
        moved=false;when=event.timestamp
    }
    override func mouseDragged(with event:NSEvent){
        let p=NSEvent.mouseLocation,dx=p.x-start.x,dy=p.y-start.y
        if !moved && hypot(dx,dy)<4{return}
        moved=true
        window?.setFrameOrigin(NSPoint(x:origin.x+dx,y:origin.y+dy))
    }
    override func mouseUp(with event:NSEvent){
        if moved {owner?.keepOnScreen(save:true)}
        else if !event.modifierFlags.contains(.control){owner?.touch(held:event.timestamp-when)}
    }
    override func rightMouseDown(with event:NSEvent){
        if let m=owner?.makeMenu(context:true){NSMenu.popUpContextMenu(m,with:event,for:self)}
    }
}

final class FloatingPet:NSObject,NSMenuDelegate {
    static let demos=[
        ("idle","挥挥手","Wave"),("working","敲键盘","Typing"),("approval","待审批","Approval"),
        ("done","完成撒花","Confetti"),("fish","偷偷钓鱼","Fishing"),("caught","被抓现行","Caught!"),
        ("coffee","喝口咖啡","Coffee"),("study","认真研究","Glasses"),("hurry","忙冒汗了","Hurry"),
        ("overtime","咖啡续杯","Refill"),("failed","抱抱键盘","Keyboard hug"),("letter","等你收信","Letter"),
        ("remote","远程加班","Remote"),("nap","打个盹","Nap")
    ]
    private let prefs:UserDefaults
    private let panel:NSPanel
    private let canvas=CloudCanvas()
    private let frames:CloudFrames
    private let offscreen:Bool
    private var sample=Sample.missing
    private var timer:Timer?
    private var demo="", response="", name=""
    private var lastChange=0.0, demoEnd=0.0, responseEnd=0.0, idleStart=0.0
    private var image:CGImage?, index = -1
    private var text="", dot=NSColor.white
    private var read=0,unread=0
    private let sizes:[CGFloat]=[124,172,228,282]
    private var sizeID:Int { min(3,max(0,prefs.integer(forKey:"cloudSize"))) }
    private var enabled:Bool {prefs.bool(forKey:"cloudShown")}
    private var pinned:Bool {prefs.bool(forKey:"cloudPinned")}
    private var pass:Bool {prefs.bool(forKey:"cloudPass")}
    private var caption:Bool {prefs.bool(forKey:"cloudCaption")}
    private var showLoad:Bool {prefs.bool(forKey:"cloudLoad")}
    private var showTitle:Bool {caption || !demo.isEmpty || urgent || sample.state == .unknown || name=="letter"}
    private var now:Double {ProcessInfo.processInfo.systemUptime}
    private var urgent:Bool {sample.state == .approval || sample.board != nil}
    var visible:Bool {panel.isVisible}
    var bounds:NSRect {panel.frame}
    var currentClip:String {name}
    init?(root:URL,prefs:UserDefaults = .standard,offscreen:Bool=false){
        guard let set=CloudFrames(root) else{return nil}
        frames=set;self.prefs=prefs;self.offscreen=offscreen
        prefs.register(defaults:["cloudShown":true,"cloudPinned":true,"cloudCaption":true,"cloudSize":1,"cloudLoad":true])
        read=prefs.object(forKey:"cloudRead")==nil ? prefs.integer(forKey:"completedCount") : prefs.integer(forKey:"cloudRead")
        panel=NSPanel(contentRect:.zero,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        super.init()
        panel.title="小云 · XiaoYun"
        panel.backgroundColor = .clear;panel.isOpaque=false;panel.hasShadow=false
        panel.hidesOnDeactivate=false;panel.isReleasedWhenClosed=false
        panel.isFloatingPanel=true;panel.animationBehavior = .none
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        panel.contentView=canvas;canvas.owner=self
        canvas.setAccessibilityLabel(ui("小云，拖动移动，右键打开菜单","XiaoYun. Drag to move, right-click for options."))
        layout(reset:prefs.object(forKey:"cloudX")==nil)
        NotificationCenter.default.addObserver(self,selector:#selector(displayChange),name:NSApplication.didChangeScreenParametersNotification,object:nil)
        apply()
    }
    func stop(){
        timer?.invalidate();timer=nil;panel.orderOut(nil)
        NotificationCenter.default.removeObserver(self)
    }
    private func layout(reset:Bool=false) {
        let area=NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1280,height:720)
        let w=sizes[sizeID],h=w+(showLoad ? 55:27)
        let p=reset ? NSPoint(x:area.maxX-w-22,y:area.minY+26) :
            NSPoint(x:prefs.double(forKey:"cloudX"),y:prefs.double(forKey:"cloudY"))
        panel.setFrame(NSRect(origin:p,size:NSSize(width:w,height:h)),display:false)
        keepOnScreen(save:true)
    }
    @objc private func displayChange(){keepOnScreen(save:false)}
    func keepOnScreen(save:Bool){
        let f=panel.frame
        let target=NSScreen.screens.first(where:{$0.frame.contains(NSPoint(x:f.midX,y:f.midY))}) ?? NSScreen.main
        guard let a=target?.visibleFrame else{return}
        let p=NSPoint(x:max(a.minX,min(f.minX,a.maxX-f.width)),y:max(a.minY,min(f.minY,a.maxY-f.height)))
        panel.setFrameOrigin(p)
        if save{prefs.set(Double(p.x),forKey:"cloudX");prefs.set(Double(p.y),forKey:"cloudY")}
    }
    private func apply(){
        panel.level=pinned ? .floating : .normal
        panel.ignoresMouseEvents=pass
        guard enabled else{panel.orderOut(nil);timer?.invalidate();timer=nil;return}
        refresh()
        if offscreen{return}
        panel.orderFrontRegardless()
        if timer==nil {
            let t=Timer(timeInterval:1.0/20,repeats:true){[weak self] _ in self?.advance()}
            t.tolerance=0.007;RunLoop.main.add(t,forMode:.common);timer=t
        }
    }
    func update(_ s:Sample){
        if s.state != sample.state || s.board != sample.board {
            idleStart=now;response=""
        }
        if sample.cpu != s.cpu || sample.ram != s.ram {canvas.needsDisplay=true}
        sample=s
        if let n=s.wins {
            if read>n {read=n}
            unread=n-read
        }
        if urgent{demo="";response=""}
        if s.pat == true && !urgent {touch(held:0,remotePat:true)}
        if enabled {refresh()}
    }
    private func elapsed(_ n:Int)->String {
        n>=3600 ? String(format:"%d:%02d:%02d",n/3600,(n/60)%60,n%60) : String(format:"%02d:%02d",n/60,n%60)
    }
    private func live()->(String,String){
        if sample.state == .approval {return ("approval",ui("待审批","Approval"))}
        if let s=sample.board{return ("remote",s == .office ? ui("远程办公中","Remote") : ui("远程加班中","Remote"))}
        switch sample.state {
        case .running:
            let s=sample.seconds
            let clip=s>=3600 ? "overtime" : s>=1800 ? "hurry" : s>=900 ? "study" : s>=300 ? "coffee" : "working"
            let n=sample.count>1 ? "×\(sample.count)" : ""
            return (clip,ui("进行中","Working")+n+"  "+elapsed(s))
        case .done:return ("done",ui("已完成","Done")+(sample.seconds>0 ? "  "+elapsed(sample.seconds) : ""))
        case .failed:return ("failed",ui("任务出错","Failed"))
        case .interrupted:return ("offline",ui("已中断","Interrupted"))
        case .offline:return ("offline",ui("连接断开","Offline"))
        case .unknown:return ("idle",ui("陪伴模式","No data"))
        default:
            if unread>0{return ("letter",ui("待签收","Mail")+"  ×\(unread)")}
            let idle=now-idleStart
            if idle>180 && idle.truncatingRemainder(dividingBy:180)<30{return ("nap",ui("打盹中","Napping"))}
            return ("idle",ui("待机","Idle"))
        }
    }
    private func refresh(){
        let t=now
        if t>=demoEnd {demo=""}
        if t>=responseEnd {response=""}
        var (action,label)=live()
        if !demo.isEmpty,let d=Self.demos.first(where:{$0.0==demo}){action=d.0;label=ui("试玩 · "+d.1,"Demo · "+d.2)}
        if !response.isEmpty {
            action=response
            if action=="nap"{label=ui("打盹中","Napping")}
            if action=="read"{label=ui("已签收","Received")}
        }
        if name != action {
            name=action;lastChange=t;index = -1
        }
        let color:NSColor
        switch action {
        case "approval":color = .systemRed
        case "done","read","letter":color = .systemGreen
        case "working","coffee","study","hurry","overtime","caught","patwork":color = .systemYellow
        case "remote":color = .systemPurple
        case "failed","offline":color = .systemGray
        default:color = .systemIndigo
        }
        if label != text || dot != color {
            text=label;dot=color;canvas.needsDisplay=true
            canvas.toolTip=text+ui("  ·  拖动移动，右键打开菜单","  ·  Drag to move, right-click for options")
        }
        advance()
    }
    private func advance(){
        let t=now
        if (!demo.isEmpty && t>=demoEnd) || (!response.isEmpty && t>=responseEnd){refresh();return}
        guard let clip=frames.atlas.clips[name] else{return}
        let i=NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? min(clip.n-1,14) : clip.index(at:t-lastChange)
        if i != index {
            image=frames.frame(name,i);index=i;canvas.needsDisplay=true
        }
    }
    func draw(in bounds:NSRect,context cg:CGContext){
        let w=bounds.width
        cg.interpolationQuality = .medium
        if let img=image {cg.draw(img,in:CGRect(x:0,y:bounds.height-w-2,width:w,height:w))}
        guard showTitle || showLoad else{return}
        let font=NSFont.monospacedDigitSystemFont(ofSize:w<150 ? 10.5 : w<190 ? 12 : 13,weight:.semibold)
        let style:[NSAttributedString.Key:Any]=[.font:font,.foregroundColor:NSColor.white]
        let size=(text as NSString).size(withAttributes:style)
        let titleH:CGFloat=showTitle ? (w<150 ? 23:26) : 0
        let loadH:CGFloat=showLoad ? (showTitle ? 26:32) : 0
        let chip=NSRect(x:0,y:3+(showTitle ? 0:18),width:min(w-3,max(showTitle ? ceil(size.width)+36 : 0,showLoad ? (w<190 ? 148:164):0)),height:titleH+loadH)
        let box=chip.offsetBy(dx:floor((w-chip.width)/2),dy:0)
        let path=NSBezierPath(roundedRect:box,xRadius:14,yRadius:14)
        NSColor(srgbRed:0.076,green:0.08,blue:0.145,alpha:0.94).setFill();path.fill()
        NSColor(white:1,alpha:0.25).setStroke();path.lineWidth=1;path.stroke()
        if showLoad {
            for (i,part) in [("CPU",sample.cpu),("RAM",sample.ram)].enumerated() {
                let amount=part.1.flatMap{(0...100).contains($0) ? $0 : nil}
                let line=(part.0+" "+(amount.map{String($0)+"%"} ?? "—")) as NSString
                let tone=i==0 ? NSColor(srgbRed:0.47,green:0.84,blue:1,alpha:1) : NSColor(srgbRed:0.77,green:0.69,blue:1,alpha:1)
                let font=NSFont.monospacedDigitSystemFont(ofSize:w<150 ? 9.5 : w<190 ? 10.5:11.5,weight:.semibold)
                let attr:[NSAttributedString.Key:Any]=[.font:font,.foregroundColor:tone]
                let center=box.minX+box.width*(i==0 ? 0.27:0.73),width=box.width*0.37
                let baseline=box.minY+(showTitle ? 7:9)
                line.draw(at:NSPoint(x:floor(center-line.size(withAttributes:attr).width/2),y:baseline+3),withAttributes:attr)
                let bar=CGRect(x:center-width/2,y:baseline,width:width,height:2.5)
                NSColor(white:1,alpha:0.18).setFill();NSBezierPath(roundedRect:bar,xRadius:1.25,yRadius:1.25).fill()
                if let value=amount,value>0 {
                    var fill=bar;fill.size.width*=CGFloat(value)/100
                    tone.setFill();NSBezierPath(roundedRect:fill,xRadius:1.25,yRadius:1.25).fill()
                }
            }
        }
        guard showTitle else{return}
        let factor=min(1,(box.width-31)/max(1,size.width))
        let centerY=box.maxY-titleH/2
        let left=box.midX-(size.width*factor+13)/2
        dot.setFill();NSBezierPath(ovalIn:NSRect(x:left,y:centerY-3.5,width:7,height:7)).fill()
        cg.saveGState();cg.translateBy(x:left+13,y:centerY-size.height*factor*0.5)
        cg.scaleBy(x:factor,y:factor);(text as NSString).draw(at:.zero,withAttributes:style);cg.restoreGState()
    }
    func touch(held:Double,remotePat:Bool=false){
        guard !urgent else{return}
        let t=now
        if !demo.isEmpty{demo="";response="";refresh();return}
        idleStart=t
        if !remotePat && sample.state == .idle && unread>0 {
            read=sample.wins ?? read;unread=0;prefs.set(read,forKey:"cloudRead")
            response="read";responseEnd=t+2.45
        } else if !remotePat && held>=0.85 && (sample.state == .idle || sample.state == .unknown) {
            response="nap";responseEnd=t+90
        } else if sample.state == .running || sample.state == .idle || sample.state == .unknown {
            response=sample.state == .running ? "patwork" : "pat";responseEnd=t+1.94
        } else {index = -1;lastChange=t}
        refresh()
    }
    func makeMenu(context:Bool=false)->NSMenu {
        let menu=NSMenu(title:ui("桌面小云","Floating pet"))
        menu.autoenablesItems=false
        @discardableResult func add(_ title:String,_ tag:Int,in m:NSMenu?=nil,checked:Bool=false)->NSMenuItem{
            let i=NSMenuItem(title:title,action:#selector(select(_:)),keyEquivalent:"")
            i.tag=tag;i.target=self;i.state=checked ? .on : .off;(m ?? menu).addItem(i);return i
        }
        add(enabled ? ui("隐藏小云","Hide pet") : ui("显示小云","Show pet"),1)
        add(ui("始终置顶","Always on top"),2,checked:pinned)
        add(ui("显示状态文字","Show status"),3,checked:caption)
        add(ui("显示主机负载 · CPU / 内存","Show host CPU / RAM"),8,checked:showLoad)
        add(ui("鼠标穿透","Click through"),4,checked:pass)
        add(ui("回到右下角","Reset position"),5)
        let sizesMenu=NSMenu()
        for (j,v) in [ui("小","Small"),ui("中","Medium"),ui("大","Large"),ui("特大","Extra large")].enumerated(){
            add(v,10+j,in:sizesMenu,checked:sizeID==j)
        }
        add(ui("大小","Size"),-1).submenu=sizesMenu
        let scenes=NSMenu();scenes.autoenablesItems=false
        add(ui("返回实况","Back to live"),20,in:scenes)
        scenes.addItem(.separator())
        for (j,d) in Self.demos.enumerated(){add(ui(d.1,d.2),30+j,in:scenes,checked:demo==d.0).isEnabled = !urgent}
        add(ui("小剧场","Try a scene"),-2).submenu=scenes
        if context {
            menu.addItem(.separator())
            add(ui("使用说明","Help"),6)
            add(ui("退出小云","Quit XiaoYun"),7)
        }
        menu.delegate=self
        return menu
    }
    func menuNeedsUpdate(_ menu:NSMenu){
        for i in menu.items {
            switch i.tag {
            case 1:i.title=enabled ? ui("隐藏小云","Hide pet") : ui("显示小云","Show pet")
            case 2:i.state=pinned ? .on : .off
            case 3:i.state=caption ? .on : .off
            case 4:i.state=pass ? .on : .off
            case 8:i.state=showLoad ? .on : .off
            case -1:for b in i.submenu?.items ?? []{b.state=b.tag==10+sizeID ? .on : .off}
            case -2:for b in i.submenu?.items ?? [] where b.tag>=30 {b.isEnabled = !urgent;b.state=Self.demos[b.tag-30].0==demo ? .on : .off}
            default:break
            }
        }
    }
    @objc func select(_ sender:NSMenuItem){
        let tag=sender.tag
        switch tag {
        case 1:prefs.set(!enabled,forKey:"cloudShown")
        case 2:prefs.set(!pinned,forKey:"cloudPinned")
        case 3:prefs.set(!caption,forKey:"cloudCaption")
        case 4:prefs.set(!pass,forKey:"cloudPass")
        case 5:
            prefs.set(true,forKey:"cloudShown");prefs.set(false,forKey:"cloudPass");layout(reset:true)
        case 6:if let url=Bundle.main.url(forResource:ui("说明","Help"),withExtension:"html"){NSWorkspace.shared.open(url)}
        case 7:NSApp.terminate(nil)
        case 8:prefs.set(!showLoad,forKey:"cloudLoad");layout()
        case 10...13:prefs.set(tag-10,forKey:"cloudSize");layout()
        case 20:demo="";response=""
        case 30..<(30+Self.demos.count):
            guard !urgent else{return}
            prefs.set(true,forKey:"cloudShown")
            demo=Self.demos[tag-30].0;demoEnd=now+12;response="";index = -1;lastChange=now
        default:return
        }
        canvas.needsDisplay=true;apply()
    }
}
