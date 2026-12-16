import Foundation
import Darwin
import CryptoKit

enum LinkProblem: Error {
    case socket, packet, adb, key
}
struct Gauge: Equatable {
    var level:Int
    var tenths:Int
    var plugged:Int
    var rendered:DeskSign?
    var ticket:String?
    init?(_ text:String) {
        let parts=text.split(separator:",",omittingEmptySubsequences:false)
        guard (3...5).contains(parts.count), let battery=Int(parts[0]), let temp=Int(parts[1]),
              let power=Int(parts[2]), (0...100).contains(battery), (-500...1000).contains(temp) else { return nil }
        level=battery;tenths=temp;plugged=power
        if parts.count>=4 {
            guard let board=DeskSign(rawValue:String(parts[3])) else {return nil}
            rendered=board
            if parts.count==5 {
                let id=String(parts[4])
                guard Knock.isValid(id) else {return nil}
                ticket=id
            }
        }
    }
    var text:String {
        let suffix=plugged==0 ? "未接电" : "已接电"
        return "电量 \(level)%  ·  \(String(format:"%.1f",Double(tenths)/10)) °C  ·  \(suffix)"
    }
}
struct Receipt {
    var mode:String
    var gauge:Gauge?
    var visible:Bool
    var ok:Bool { mode=="USB" || mode=="Wi-Fi" }
    func confirms(_ board:DeskSign?) -> Bool {
        ok && visible && board != nil && gauge?.rendered == board
    }
    var text:String {
        if !ok { return mode }
        return "Pixel 3  ·  \(mode)  ·  " + (visible ? "已连接" : "应用在后台")
    }
    static func waiting(_ text:String) -> Receipt { Receipt(mode:text,gauge:nil,visible:false) }
}
func isPrivate(_ s:String) -> Bool {
    let parts=s.split(separator:".",omittingEmptySubsequences:false)
    guard parts.count==4 else{return false}
    let a=parts.compactMap{UInt8($0)}
    guard a.count==4, a.map({String($0)}).joined(separator:".")==s else{return false}
    return a[0]==10 || (a[0]==192 && a[1]==168) || (a[0]==172 && (16...31).contains(a[1]))
}

struct Pairing {
    let dir:URL
    let secret:Data
    private(set) var address:String?
    private(set) var serial:String?
    static var location:URL {
        FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/CodexPixelLight",isDirectory:true)
    }
    init(dir:URL=Pairing.location) throws {
        self.dir=dir
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        let url=dir.appendingPathComponent("pair.bin")
        if !FileManager.default.fileExists(atPath:url.path) {
            let random=SymmetricKey(size:.bits256).withUnsafeBytes{Data($0)}
            try random.write(to:url,options:.withoutOverwriting)
            guard chmod(url.path,0o600)==0 else {throw LinkProblem.key}
        }
        secret=try Data(contentsOf:url)
        guard secret.count==32 else {throw LinkProblem.key}
        if let s=try? String(contentsOf:dir.appendingPathComponent("paired-ip"),encoding:.utf8),isPrivate(s) {address=s}
        if let s=try? String(contentsOf:dir.appendingPathComponent("paired-device"),encoding:.utf8),!s.isEmpty {serial=s}
    }
    mutating func remember(address ip:String, serial id:String) {
        if isPrivate(ip) && address != ip {
            writePrivate(ip,"paired-ip");address=ip
        }
        if serial != id { writePrivate(id,"paired-device");serial=id }
    }
    private func writePrivate(_ str:String,_ name:String) {
        let u=dir.appendingPathComponent(name)
        try? Data(str.utf8).write(to:u,options:.atomic)
        _=chmod(u.path,0o600)
    }
}

func packet(_ sample:Sample, pair:String?=nil) throws -> Data {
    var frame:[String:Any] = ["state":sample.state.rawValue,"count":sample.count,"seconds":sample.seconds,
                              "stamp":Int64(Date().timeIntervalSince1970*1000)]
    if let pair=pair { frame["pair"]=pair }
    if let board=sample.board {
        frame["board"]=board.rawValue
        if let door=sample.door,door=="ready" || door.range(of:"^[0-9a-f]{12}:[0-3]$",options:.regularExpression) != nil && door.utf8.count==14 {
            frame["door"]=door
        }
    }
    if let wins=sample.wins, (0...2147483647).contains(wins) { frame["wins"]=wins }
    if let cpu=sample.cpu,(0...100).contains(cpu){frame["cpu"]=cpu}
    if let ram=sample.ram,(0...100).contains(ram){frame["ram"]=ram}
    if sample.pat==true && sample.acceptsPat {frame["pat"]=true}
    return try JSONSerialization.data(withJSONObject:frame,options:.withoutEscapingSlashes)
}

private final class Connection {
    private let fd:Int32
    init(_ ip:String,_ port:UInt16,udp:Bool) throws {
        let s=socket(AF_INET,udp ? SOCK_DGRAM : SOCK_STREAM,0)
        guard s >= 0 else {throw LinkProblem.socket}
        var t=timeval(tv_sec:0,tv_usec:udp ? 670000:900000)
        _=setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,&t,socklen_t(MemoryLayout.size(ofValue:t)))
        _=setsockopt(s,SOL_SOCKET,SO_SNDTIMEO,&t,socklen_t(MemoryLayout.size(ofValue:t)))
        var flag:Int32=1
        _=setsockopt(s,SOL_SOCKET,SO_NOSIGPIPE,&flag,socklen_t(MemoryLayout.size(ofValue:flag)))
        var addr=sockaddr_in()
        addr.sin_len=UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family=sa_family_t(AF_INET)
        addr.sin_port=port.bigEndian
        guard inet_pton(AF_INET,ip,&addr.sin_addr)==1 else { Darwin.close(s); throw LinkProblem.socket }
        let result=withUnsafePointer(to:&addr){ ptr in
            ptr.withMemoryRebound(to:sockaddr.self,capacity:1){Darwin.connect(s,$0,socklen_t(MemoryLayout<sockaddr_in>.size))}
        }
        guard result==0 else {Darwin.close(s);throw LinkProblem.socket}
        fd=s
    }
    deinit {Darwin.close(fd)}
    func transfer(_ data:Data, line:Bool=false) throws -> Data {
        let n=data.withUnsafeBytes{Darwin.send(fd,$0.baseAddress,$0.count,0)}
        guard n==data.count else {throw LinkProblem.socket}
        var result=Data()
        var bytes=[UInt8](repeating:0,count:512)
        repeat {
            let size=Darwin.recv(fd,&bytes,bytes.count,0)
            guard size>0 else {throw LinkProblem.socket}
            result.append(contentsOf:bytes.prefix(size))
        } while line && result.last != 10 && result.count<512
        return result
    }
}

final class Wireless {
    private var socket:Connection?
    private var peer:String?
    private func key(_ name:String,_ base:Data) -> SymmetricKey {
        SymmetricKey(data:SHA256.hash(data:Data(name.utf8)+base))
    }
    func exchange(_ state:Sample, pairing:Pairing) throws -> Receipt {
        guard let ip=pairing.address,isPrivate(ip) else {throw LinkProblem.key}
        do {
            if socket==nil || ip != peer { socket=try Connection(ip,49371,udp:true);peer=ip }
            guard let s=socket else {throw LinkProblem.socket}
            let sealed=try AES.GCM.seal(packet(state),using:key("codexlight/send/v1",pairing.secret))
            guard let data=sealed.combined else {throw LinkProblem.packet}
            let response=try s.transfer(data)
            let box=try AES.GCM.SealedBox(combined:response)
            let msg=try AES.GCM.open(box,using:key("codexlight/ack/v1",pairing.secret),authenticating:data.prefix(12))
            guard let battery=Gauge(String(decoding:msg,as:UTF8.self)) else {throw LinkProblem.packet}
            return Receipt(mode:"Wi-Fi",gauge:battery,visible:true)
        } catch { socket=nil;throw error }
    }
}

enum Android {
    static var executable:URL? {
        let home=NSHomeDirectory()
        let paths=[home+"/Library/Android/sdk/platform-tools/adb",home+"/.local/bin/adb","/opt/homebrew/bin/adb","/usr/local/bin/adb"]
        return paths.first(where:{ FileManager.default.isExecutableFile(atPath:$0) }).map{URL(fileURLWithPath:$0)}
    }
    /// Only adb and fixed argument arrays. No shell evaluation or wireless-debugging listener.
    static func run(_ args:[String], seconds:Double=2.5) throws -> String {
        guard let path=executable else {throw LinkProblem.adb}
        let p=Process(), pipe=Pipe()
        p.executableURL=path;p.arguments=args
        p.standardOutput=pipe;p.standardError=FileHandle.nullDevice;p.standardInput=FileHandle.nullDevice
        let done=DispatchSemaphore(value:0)
        p.terminationHandler={ _ in done.signal() }
        try p.run()
        if done.wait(timeout:.now()+seconds) == .timedOut {
            if p.isRunning { p.terminate() }
            throw LinkProblem.adb
        }
        guard p.terminationStatus==0 else {throw LinkProblem.adb}
        let data=pipe.fileHandleForReading.readDataToEndOfFile()
        return String(decoding:data,as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
    }
    static func find(serial:String?) -> (String?,String) {
        guard let output=try? run(["devices","-l"]) else {return(nil,"请检查 adb")}
        var devices=[String](), untrusted=false
        for line in output.split(separator:"\n") {
            let f=line.split(whereSeparator:{$0.isWhitespace}).map(String.init)
            guard f.count>2,line.contains("usb:") else {continue}
            if let target=serial,f[0] != target {continue}
            if f[1]=="unauthorized" {untrusted=true;continue}
            guard f[1]=="device",f.contains("model:Pixel_3"),f.contains("device:blueline") else {continue}
            devices.append(f[0])
        }
        if devices.count==1 {return(devices.first,"")}
        if devices.count>1 {return(nil,"请只连接一台 Pixel 3")}
        return (nil,untrusted ? "请在 Pixel 3 允许 USB 调试" : "等待 Pixel 3 连接")
    }
    static func launch(serial:String,install:Bool) throws {
        if install {
            guard let url=Bundle.main.url(forResource:"Pixel3-Codex",withExtension:"apk") else { throw LinkProblem.adb }
            let result=try run(["-s",serial,"install","--no-streaming","-r",url.path],seconds:40)
            guard result.contains("Success") else {throw LinkProblem.adb}
        }
        _=try run(["-s",serial,"shell","am","start","-n","cn.desk.codexlight/.MainActivity"],seconds:6)
    }
}

final class Cable {
    private var socket:Connection?
    private var port:UInt16?
    private(set) var target:String?
    private var provision=true
    var connected:Bool {socket != nil}
    func disconnect() {
        socket=nil
        if let id=target,let p=port {
            _=try? Android.run(["-s",id,"forward","--remove","tcp:\(p)"],seconds:1.2)
        }
        port=nil;target=nil;provision=true
    }
    func connect(serial:String) throws {
        disconnect()
        let str=try Android.run(["-s",serial,"forward","tcp:0","localabstract:cn.desk.codexlight.v1"])
        guard let p=UInt16(str) else { throw LinkProblem.adb }
        port=p; target=serial
        socket=try Connection("127.0.0.1",p,udp:false)
    }
    func exchange(_ state:Sample, pairing:inout Pairing, allowWifi:Bool) throws -> Receipt {
        guard let s=socket,let id=target else {throw LinkProblem.socket}
        var d=try packet(state,pair:provision ? (allowWifi ? pairing.secret.base64EncodedString() : "") : nil)
        d.append(10)
        let result=String(decoding:try s.transfer(d,line:true),as:UTF8.self)
        let parts=result.split(whereSeparator:{$0.isWhitespace}).map(String.init)
        guard parts.count==4,parts[0]=="OK" else {throw LinkProblem.packet}
        provision=false
        pairing.remember(address:parts[1],serial:id)
        return Receipt(mode:"USB",gauge:Gauge(parts[2]),visible:parts[3]=="1")
    }
}

final class Link {
    private var pairing:Pairing
    private let cable=Cable()
    private let wireless=Wireless()
    private var retry=Date.distantPast
    private var reason="等待 Pixel 3 连接"
    init() throws {pairing=try Pairing()}
    func reset() {cable.disconnect();retry = .distantPast}
    func launch(install:Bool) -> String {
        reset()
        let (id,hint)=Android.find(serial:pairing.serial)
        guard let target=id else {return hint}
        do {try Android.launch(serial:target,install:install);return "已在 Pixel 3 上打开"}
        catch {return install ? "安装失败，请确认 Pixel 3 已解锁" : "请先安装手机端"}
    }
    func publish(_ state:Sample, mode:Int) -> Receipt {
        // 0 = USB first, 1 = wireless only (after provisioning), 2 = USB only.
        if mode != 1 {
            if !cable.connected && Date()>=retry {
                retry=Date().addingTimeInterval(5)
                let (id,hint)=Android.find(serial:pairing.serial)
                reason=hint
                if let serial=id {
                    do { try cable.connect(serial:serial) }
                    catch {cable.disconnect();reason="请在 Pixel 3 打开状态灯"}
                }
            }
            if cable.connected {
                do {return try cable.exchange(state,pairing:&pairing,allowWifi:mode != 2)}
                catch {cable.disconnect();reason="请在 Pixel 3 打开状态灯";retry=Date().addingTimeInterval(3)}
            }
        }
        if mode != 2 {
            if let viaWifi=try? wireless.exchange(state,pairing:pairing) {return viaWifi}
            if mode==1 {return .waiting(pairing.address==nil ? "请用 USB 完成首次配对" : "等待 Wi-Fi，请检查手机应用")}
        }
        return .waiting(reason.isEmpty ? "等待 Pixel 3 连接" : reason)
    }
}
