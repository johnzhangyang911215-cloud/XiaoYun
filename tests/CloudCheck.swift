import AppKit

@main struct CloudCheck {
    static func main() throws {
        let app=NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let dir=URL(fileURLWithPath:"windows/frames")
        let key="local.xiaoyun.check."+UUID().uuidString
        let settings=UserDefaults(suiteName:key)!
        defer { settings.removePersistentDomain(forName:key) }
        let cloud=FloatingPet(root:dir,prefs:settings,offscreen:true)!
        let atlas=CloudFrames(dir)!
        var total=0
        for (key,clip) in atlas.atlas.clips {
            for i in 0..<clip.n {
                let img=atlas.frame(key,i)!
                precondition(img.width==360 && img.height==360)
                total+=1
            }
            precondition(clip.index(at:Double(clip.n)/Double(clip.fps)+0.001)==clip.start)
        }
        let sheet=NSImage(size:NSSize(width:760,height:488))
        sheet.lockFocus()
        for (i,s) in [
          Sample(state:.idle),Sample(state:.running,count:1,seconds:67),
          Sample(state:.approval),Sample(state:.done,seconds:30),Sample(state:.failed),
          Sample(state:.running,seconds:3600),Sample(state:.idle,board:.office),Sample(state:.idle,wins:3)
        ].enumerated(){
            var frame=s
            frame.cpu=[7,54,23,12,100,87,25,0][i]
            frame.ram=[39,62,70,42,100,85,45,28][i]
            cloud.update(frame)
            let cg=NSGraphicsContext.current!.cgContext
            cg.saveGState();cg.translateBy(x:CGFloat(i%4)*190+9,y:i<4 ? 249:5)
            cloud.draw(in:NSRect(origin:.zero,size:cloud.bounds.size),context:cg)
            cg.restoreGState()
        }
        sheet.unlockFocus()
        let bitmap=NSBitmapImageRep(data:sheet.tiffRepresentation!)!
        try bitmap.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:".build/native-cloud.png"))
        precondition(cloud.currentClip=="letter")
        cloud.touch(held:0);precondition(cloud.currentClip=="read")
        precondition(settings.integer(forKey:"cloudRead")==3)
        cloud.update(Sample(state:.running,count:1,seconds:40))
        for (t,s) in [(30,"working"),(300,"coffee"),(900,"study"),(1800,"hurry"),(3600,"overtime")] {
            cloud.update(Sample(state:.running,count:1,seconds:t))
            precondition(cloud.currentClip==s)
        }
        let menu=cloud.makeMenu()
        let height=cloud.bounds.height
        cloud.select(menu.item(withTag:8)!)
        precondition(!settings.bool(forKey:"cloudLoad") && cloud.bounds.height==height-28)
        cloud.select(menu.item(withTag:8)!)
        precondition(settings.bool(forKey:"cloudLoad") && cloud.bounds.height==height)
        for (i,d) in FloatingPet.demos.enumerated(){
            cloud.select(menu.item(withTag:-2)!.submenu!.item(withTag:30+i)!)
            precondition(cloud.currentClip==d.0)
        }
        cloud.update(Sample(state:.approval,board:.office))
        precondition(cloud.currentClip=="approval")
        cloud.select(menu.item(withTag:-2)!.submenu!.item(withTag:30)!)
        precondition(cloud.currentClip=="approval")
        cloud.update(Sample(state:.idle))
        cloud.touch(held:1.2);precondition(cloud.currentClip=="nap")
        cloud.touch(held:0);precondition(cloud.currentClip=="pat")
        cloud.select(menu.item(withTag:4)!)
        precondition(settings.bool(forKey:"cloudPass"))
        cloud.select(menu.item(withTag:5)!)
        precondition(!settings.bool(forKey:"cloudPass"))
        for i in 0...3{
            cloud.select(menu.item(withTag:-1)!.submenu!.item(withTag:10+i)!)
            precondition(Int(cloud.bounds.width)==[124,172,228,282][i])
        }
        cloud.stop()
        let a=HostUsage.Ticks(user:100,system:100,idle:900,nice:0)
        precondition(HostUsage.Ticks(user:150,system:110,idle:940,nice:0).usage(since:a)==60)
        precondition(a.usage(since:a)==nil)
        precondition(HostUsage.Ticks(user:4,system:0,idle:10,nice:0).usage(since:.init(user:UInt32.max-5,system:0,idle:0,nice:0))==50)
        precondition(HostUsage.memory(anonymous:65,wired:16,compressed:6,purgeable:11,pages:100)==76)
        precondition(HostUsage.memory(anonymous:65,wired:16,compressed:6,purgeable:11,pages:0)==nil)
        var load=HostUsage()
        let first=load.read(now:0)
        precondition(first.cpu==nil && (0...100).contains(first.ram ?? -1))
        precondition(load.read(now:1).cpu==nil)
        Thread.sleep(forTimeInterval:0.25)
        let second=load.read(now:2.3)
        precondition((0...100).contains(second.cpu ?? -1))
        precondition(load.read(now:99).cpu==nil)
        precondition(load.read(enabled:false)==(nil,nil))
        print("Host load: live CPU \(second.cpu!)%, RAM \(second.ram!)%. Wrap, missing data, caching, suspend, toggle passed.")
        print("macOS: \(total) transparent frames, all scenes, all sizes, nap, pat, receipt, reset and priority passed")
    }
}
