import Foundation
import Darwin
private var checks=0
func check(_ valid:@autoclosure ()->Bool,_ name:String) {
    if !valid(){fputs("FAIL \(name)\n",stderr);exit(1)}
    checks+=1
}
func task(_ id:String,_ status:String="inProgress",from start:Int=100,until end:Int=0,held:Bool=true,visible:Bool=true) -> Turn {
    return Turn(thread:id,turn:id+"-turn",status:status,started:start,ended:end,duration:max(0,end-start)*1000,held:held,visible:visible)
}
func choose(_ items:[Turn],pending:Set<String>=[],now:Int=140,linger:Int=60)->Sample {
    var l=LampLogic()
    return l.select(items,approvals:pending,now:now,linger:linger)
}
let a=task("a")
let b=task("b",from:125)
let end=task("z","completed",until:135)
let failed=task("f","failed",until:139)
let sub=task("s",visible:false)
check(choose([]).state == .idle,"empty")
check(choose([a])==Sample(state:.running,count:1,seconds:40),"active clock")
check(choose([a,b,end])==Sample(state:.running,count:2,seconds:40),"concurrent unfinished first")
check(choose([a,b,end],pending:["b"]).state == .approval,"approval priority")
check(choose([a,sub],pending:["s"]).state == .approval,"approval in a child")
check(choose([sub]).state == .idle,"background child excluded from counts")
check(choose([task("stale",held:false)]).state == .idle,"stale turn")
check(choose([end])==Sample(state:.done,count:1,seconds:35),"success duration")
check(choose([end],now:194).state == .done,"just before timeout")
check(choose([end],now:195).state == .idle,"exact timeout")
check(choose([end],now:196,linger:300).state == .done,"custom duration")
check(choose([end,failed]).state == .failed,"error never green")
check(choose([task("x","interrupted",until:140)]).state == .interrupted,"cancel")
check(choose([task("x","unexpected",until:140)]).state == .unknown,"unrecognized")
check(choose([task("x","completed",until:900)]).state == .idle,"future timestamp")
check(choose([task("new",from:155)]).seconds==0,"clock skew")
var life=LampLogic()
_ = life.select([a],approvals:[],now:120,linger:60)
check(life.select([],approvals:[],now:121,linger:60).state == .interrupted,"lost writer never green")
check(life.select([],approvals:[],now:182,linger:60).state == .idle,"lost writer cooldown")
var t=ApprovalTracker()
func event(_ name:String,_ at:Double,_ id:String="a",_ pid:String="p"){
    t.accept(Trace(process:pid,thread:id,event:name,at:at))
}
func pending(_ now:Double=130)->Set<String>{t.waiting(["a":100,"b":120],now:now)}
event("flag",100);event("turnStart",100.01)
check(pending().isEmpty,"ordinary status change is not approval")
event("tool",101);event("open",101.1);event("close",101.15);event("flag",101.2);event("turnEnd",101.21)
check(pending().isEmpty,"completed tool is not approval")
event("question",102);event("open",102.1);event("flag",102.15)
check(pending().isEmpty,"ordinary question is not approval")
event("tool",103);event("open",103.05);event("flag",103.06)
check(pending(103.2).isEmpty,"debounce")
check(pending(104)==["a"],"tool request pending")
event("resolved",105);event("flag",105.2);event("close",105.3)
check(pending(106).isEmpty,"resolved is not sticky")
event("tool",107);event("flag",107.1)
check(pending(110)==["a"],"permission request without item-start")
event("decision",111)
check(pending(112).isEmpty,"explicit decision clears")
event("tool",114);event("open",114.1);event("flag",114.11);event("turnStart",114.12)
check(pending(115).isEmpty,"turn lifecycle veto")
event("tool",121);event("open",121.1);event("flag",121.11)
event("tool",123,"b","q");event("open",123.1,"b","q");event("flag",123.11,"b","q")
check(pending()==["a","b"],"parallel processes")
event("resolved",124,"b","q")
check(pending()==["a"],"process-specific resolution")
check(t.waiting(["a":125],now:130).isEmpty,"old request not carried into the next turn")
for addr in ["172.16.0.1","192.168.0.5","10.15.1.2","172.31.10.253"]{check(isPrivate(addr),"private LAN")}
for addr in ["8.8.8.8","172.32.0.1","127.0.0.1","01.2.3.4","192.168.1.256","192.168.1.5:88","10.0.0.1\n","\u{0}","::1","10.0..1"]{check(!isPrivate(addr),"reject non-private or invalid peer")}
check(Gauge("84,302,1")?.text.contains("30.2") == true,"temperature formatting")
check(Gauge("101,294,0")==nil,"malformed battery level")
check(Gauge("50,bad,0")==nil,"malformed battery reading")
check(Gauge("50,295,1,other")==nil,"reject unexpected confirmation")
check(Gauge("50,295,1,")==nil,"empty field")
check(Gauge("50,295,1,office,extra")==nil,"extra field")
for link in ["USB","Wi-Fi"] {
    let plain=Receipt(mode:link,gauge:Gauge("50,295,1"),visible:true)
    check(!plain.confirms(nil) && !plain.confirms(.overtime),"legacy acknowledgement not a confirmation")
    var reply=Receipt(mode:link,gauge:Gauge("50,295,1,office"),visible:true)
    check(reply.confirms(.office) && !reply.confirms(.overtime),"matching sign only")
    reply.visible=false
    check(!reply.confirms(.office),"never confirm background")
}
let wire=try JSONSerialization.jsonObject(with:choose([a]).wire) as! [String:Any]
check(Set(wire.keys)==["state","count","seconds"],"minimal output")

for state in [LampState.approval,.offline,.unknown,.failed,.interrupted,.idle,.running,.done] {
    var live=Sample(state:state)
    let normal=try JSONSerialization.jsonObject(with:packet(live)) as! [String:Any]
    check(normal["pat"]==nil,"no automatic interaction")
    live.pat=true
    let greet=try JSONSerialization.jsonObject(with:packet(live)) as! [String:Any]
    check((greet["pat"] as? Bool ?? false)==[.idle,.running,.done].contains(state),"safe pat states")
    check(greet["state"] as? String==state.rawValue,"greeting never changes status")
}
let hostPath="/Applications/UURemote.app/Contents/Helpers/UURemoteServer"
let clientPath="/Applications/UURemote.app/Contents/MacOS/UURemote"
let uuDisplay:[String:Any]=["AssertType":"PreventUserIdleDisplaySleep",
                             "AssertName":"UURemote Disable Display Sleep","AssertLevel":255]
func probeSignal(_ a:[String:Any],_ path:String?)->UUSignal {
    UUSignal.classify([12:[a]]){_ in path}
}
check(probeSignal(uuDisplay,hostPath) == .active,"controlled side display assertion")
check(probeSignal(uuDisplay,"/Users/local"+hostPath) == .active,"per-user app folder")
check(probeSignal(uuDisplay,clientPath) == .inactive,"outbound not inbound")
check(probeSignal(uuDisplay,"/tmp/UURemoteServer") == .inactive,"executable name alone insufficient")
check(probeSignal(uuDisplay,nil) == .unavailable,"missing owner fails safely")
var ignored=uuDisplay
ignored["AssertLevel"]=0
check(probeSignal(ignored,hostPath) == .inactive,"released assertion")
ignored["AssertLevel"]=nil
check(probeSignal(ignored,hostPath) == .inactive,"unspecified level")
ignored=uuDisplay
ignored["AssertName"]="Wake Up Display"
check(probeSignal(ignored,hostPath) == .inactive,"unrelated assertion")
ignored["AssertType"]="UserIsActive"
check(probeSignal(ignored,hostPath) == .inactive,"wake-up tail")
ignored["AssertType"]="PreventUserIdleSystemSleep"
ignored["AssertName"]="UURemote Disable Idle System Sleep"
var resolutions=0
let resident=UUSignal.classify([45:[ignored]]){_ in resolutions+=1;return clientPath}
check(resident == .inactive && resolutions==0,"resident UU client skipped without path lookup")
check(UUSignal.classify([1:[ignored,uuDisplay],2:[ignored]]){$0==1 ? hostPath:clientPath} == .active,"multiple processes")
let origin=Date(timeIntervalSince1970:1000)
var signs=SignController()
func sign(_ signal:UUSignal, _ delta:Double, _ mode:SignMode = .automatic, _ title:DeskSign = .overtime)->DeskSign? {
    signs.resolve(mode:mode,title:title,signal:signal,at:origin.addingTimeInterval(delta))
}
check(sign(.inactive,0)==nil,"absent")
check(sign(.unavailable,1)==nil,"first failed query")
check(sign(.active,2) == .overtime,"immediate sign")
check(sign(.inactive,5.9) == .overtime,"short reconnect grace")
check(sign(.active,6) == .overtime,"reconnected")
check(sign(.unavailable,7) == .overtime,"one failed query")
check(sign(.inactive,10)==nil,"release timeout")
check(sign(.active,11,.off)==nil,"off always wins")
check(sign(.unavailable,12,.hour,.office) == .office,"timed fallback without IOKit")
check(sign(.inactive,13,.always) == .overtime,"manual fallback")
check(sign(.inactive,14)==nil,"automatic reset")
check(sign(.active,15) == .overtime && sign(.unavailable,22)==nil,"prolonged unavailable clears")
check(sign(.active,30) == .overtime && sign(.inactive,29)==nil,"backwards clock")
let suite="cn.desk.codexlight.temp."+UUID().uuidString
let prefs=UserDefaults(suiteName:suite)!
defer {prefs.removePersistentDomain(forName:suite)}
check(SignMode.current(prefs,at:origin) == .automatic,"default auto")
prefs.set(SignMode.hour.rawValue,forKey:"signMode")
prefs.set(4600,forKey:"signUntil")
check(SignMode.current(prefs,at:origin.addingTimeInterval(3599)) == .hour,"manual lease")
check(SignMode.current(prefs,at:origin.addingTimeInterval(3600)) == .automatic,"lease expiry")
for state in [LampState.approval,.offline,.unknown,.failed,.interrupted,.idle,.running,.done] {
    for board in DeskSign.allCases {
        let live=Sample(state:state,count:999,seconds:31536000,pat:true,board:board)
        let data=try packet(live,pair:String(repeating:"X",count:44))
        let json=try JSONSerialization.jsonObject(with:data) as! [String:Any]
        check(Set(json.keys)==["state","count","seconds","board","stamp","pair"],"no wild text or interactions")
        check(json["state"] as? String==state.rawValue && json["board"] as? String==board.rawValue,"task and sign coexist")
        check(data.count<=255,"USB packet bound")
    }
}

var tally=SuccessTally()
check(tally.update([("old",100)],now:101)==0,"establish baseline")
check(tally.update([("old",100),("a",102),("b",102),("a",102)],now:102)==2,"concurrent wins exactly once")
check(tally.update([("a",102),("b",102)],now:103)==0,"green heartbeat is not another win")
check(tally.update([("retro",87),("next",105)],now:105)==1,"no historical count changes")
check(tally.update([("future",400)],now:107)==0,"future not counted")

func bellReceipt(_ ticket:String,mode:String="USB",visible:Bool=true,board:DeskSign = .office) -> Receipt {
    let reading="81,290,1,"+board.rawValue+(ticket.isEmpty ? "" : ","+ticket)
    return Receipt(mode:mode,gauge:Gauge(reading),visible:visible)
}
let ticket="0099ee45acfa",ticketB="de1133a77fbd"
for invalid in ["","aabbccddeef","00bad-------","01234567890f\n","aa01ccddbbff00","0011223344MM","aabbccddee🟣"]{
    check(!Knock.isValid(invalid),"reject forged or partial ticket")
}
for link in ["USB","Wi-Fi"] {
    for reply in DeskReply.allCases {
        var d=Doorbell()
        check(d.frame(for:nil,now:0)==nil,"no door outside sign")
        d.receive(bellReceipt(ticket,mode:link),now:1)
        check(d.pending==nil,"no requests outside sign")
        check(d.frame(for:.office,now:2)=="ready","announce feature")
        d.receive(bellReceipt(ticket,mode:link,visible:false),now:2)
        d.receive(bellReceipt(ticket,mode:link,board:.overtime),now:2)
        check(d.pending==nil,"no request without matching foreground")
        d.receive(bellReceipt(ticket,mode:link),now:2.2)
        check(d.pending?.ticket==ticket,"one visitor")
        d.receive(bellReceipt(ticket,mode:link),now:2.8)
        check(d.pending?.started==2.2,"idempotent request")
        check(d.frame(for:.office,now:3)==ticket+":0","delivery acknowledgement")
        d.answer(reply,ticket:ticketB,now:3.1)
        check(d.pending != nil,"old dialog cannot answer new request")
        d.answer(reply,ticket:ticket,now:3.3)
        d.answer(.contact,ticket:ticket,now:3.4)
        check(d.pending==nil && d.frame(for:.office,now:3.5)==ticket+":"+String(reply.rawValue),"first reply immutable")
        d.receive(bellReceipt("",mode:link),now:4.6)
        check(d.frame(for:.office,now:5)=="ready","reply delivered")
        d.receive(bellReceipt(ticketB,mode:link),now:6)
        check(d.pending==nil,"throttle additional rings")
        d.receive(bellReceipt(ticket,mode:link),now:22)
        check(d.pending==nil,"ignore old replay")
        d.receive(bellReceipt(ticketB,mode:link),now:23)
        check(d.pending != nil && d.frame(for:.office,now:29)=="ready","disconnect clears visitor")
        check(d.frame(for:nil,now:30)==nil,"remove when remote ends")
    }
}
var d=Doorbell()
_=d.frame(for:.office,now:0)
for i in 0...90 { d.receive(bellReceipt(ticket),now:Double(i)) }
check(d.pending==nil,"90-second expiry even with retries")
var longFrame=Sample(state:.interrupted,count:999,seconds:31536000,board:.overtime,wins:2147483647,door:ticket+":3")
longFrame.cpu=100;longFrame.ram=100
let full=try packet(longFrame,pair:String(repeating:"/",count:44))
let sent=try JSONSerialization.jsonObject(with:full) as! [String:Any]
check(full.count<=255&&sent["door"] as? String==ticket+":3"&&sent["wins"] as? Int==2147483647,"largest message still fits")
check(sent["cpu"] as? Int==100 && sent["ram"] as? Int==100,"valid usage")
longFrame.cpu = -1;longFrame.ram=101
let cleaned=try JSONSerialization.jsonObject(with:packet(longFrame)) as! [String:Any]
check(cleaned["cpu"]==nil && cleaned["ram"]==nil,"no invalid loads")
longFrame.door="free text"
let blocked=try JSONSerialization.jsonObject(with:packet(longFrame)) as! [String:Any]
check(blocked["door"]==nil,"no arbitrary replies")
longFrame.board=nil;longFrame.door="ready"
let plain=try JSONSerialization.jsonObject(with:packet(longFrame)) as! [String:Any]
check(plain["door"]==nil,"door closed unless sign visible")

print("\(checks) Swift checks passed")
