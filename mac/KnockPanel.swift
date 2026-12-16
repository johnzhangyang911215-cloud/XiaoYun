import AppKit

/// A small local reply surface. It never takes keyboard focus away from the remote user.
final class KnockPanel:NSObject {
    private(set) var window:NSPanel!
    private var onAnswer:((DeskReply)->Void)?
    init(icon:NSImage) {
        super.init()
        let rect=NSRect(x:0,y:0,width:328,height:217)
        let p=NSPanel(contentRect:rect,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        p.title="小云 · 工位有人找你"
        p.backgroundColor = .clear
        p.isOpaque=false;p.hasShadow=true;p.hidesOnDeactivate=false
        p.isReleasedWhenClosed=false;p.isFloatingPanel=true;p.level = .floating
        p.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.transient,.ignoresCycle]
        p.appearance=NSAppearance(named:.darkAqua)
        let surface=NSView(frame:rect)
        surface.wantsLayer=true
        surface.layer?.backgroundColor=NSColor(srgbRed:0.09,green:0.085,blue:0.13,alpha:1).cgColor
        surface.layer?.cornerRadius=22
        surface.layer?.borderWidth=1
        surface.layer?.borderColor=NSColor(white:1,alpha:0.15).cgColor
        p.contentView=surface
        let image=NSImageView(frame:NSRect(x:14,y:158,width:47,height:47))
        image.image=icon;image.imageScaling = .scaleProportionallyUpOrDown
        surface.addSubview(image)
        func label(_ text:String,_ y:Int,_ size:CGFloat,_ weight:NSFont.Weight,_ color:NSColor){
            let l=NSTextField(labelWithString:text)
            l.font = .systemFont(ofSize:size,weight:weight);l.textColor=color;l.sizeToFit()
            l.setFrameOrigin(NSPoint(x:69,y:y));surface.addSubview(l)
        }
        label(ui("工位有人找你","Someone knocked"),181,16,.semibold,.white)
        label(ui("选一句话，让小云举牌回复","Choose a reply for the phone"),160,12,.regular,NSColor(white:0.76,alpha:1))
        let close=NSButton(title:"×",target:self,action:#selector(dismiss))
        close.frame=NSRect(x:284,y:168,width:30,height:30);close.isBordered=false
        close.font = .systemFont(ofSize:21);close.toolTip="稍后从菜单栏回复"
        close.setAccessibilityLabel("收起提醒")
        surface.addSubview(close)
        for (i,option) in DeskReply.allCases.enumerated(){
            let button=NSButton(title:option.label,target:self,action:#selector(send(_:)))
            button.frame=NSRect(x:16,y:105-i*44,width:296,height:37)
            button.isBordered=false;button.tag=option.rawValue
            button.wantsLayer=true;button.layer?.cornerRadius=11
            button.layer?.backgroundColor=(i==0 ? NSColor(srgbRed:0.79,green:0.69,blue:1,alpha:1):NSColor(white:1,alpha:0.085)).cgColor
            let ink=i==0 ? NSColor(srgbRed:0.14,green:0.06,blue:0.21,alpha:1) : NSColor.white
            let copy=ui(option.label,["Got it, I'll be in touch","Give me 5 minutes","Contact me on DingTalk"][i])
            button.attributedTitle=NSAttributedString(string:copy,attributes:[
                .font:NSFont.systemFont(ofSize:14,weight:.medium),.foregroundColor:ink])
            button.setAccessibilityLabel(copy)
            surface.addSubview(button)
        }
        window=p
    }
    @objc func dismiss(){window.orderOut(nil)}
    @objc private func send(_ sender:NSButton) {
        guard let reply=DeskReply(rawValue:sender.tag),let action=onAnswer else{return}
        onAnswer=nil;dismiss();action(reply)
    }
    func show(_ action:@escaping (DeskReply)->Void) {
        onAnswer=action
        let frame=(NSScreen.main ?? NSScreen.screens.first)?.visibleFrame ?? .zero
        window.setFrameTopLeftPoint(NSPoint(x:frame.maxX-window.frame.width-18,y:frame.maxY-14))
        window.orderFrontRegardless()
    }
}
