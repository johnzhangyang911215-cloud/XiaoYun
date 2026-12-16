import Foundation

// Keep turn IDs in memory only. A fresh monitor establishes a baseline, even if the
// green light is still on. Multiple completions between samples all count.
struct SuccessTally {
    private var seen = [String:Int]()
    private var lastPoll: Int?
    mutating func update(_ completed: [(String,Int)], now: Int) -> Int {
        let watermark=lastPoll
        if let previous=watermark, now < previous-5 {seen.removeAll();lastPoll=nil}
        seen=seen.filter{$0.value>=now-120}
        var count=0
        for (key,end) in completed where !key.isEmpty && end>0 && end<=now+5 {
            if seen[key]==nil, let previous=lastPoll, end>=previous-3 {count+=1}
            seen[key]=end
        }
        lastPoll=now
        return count
    }
}

enum DeskReply: Int, CaseIterable, Codable {
    case contact=1, five, ding
    var label:String {
        switch self {
        case .contact:return "收到，马上联系你"
        case .five:return "请稍等 5 分钟"
        case .ding:return "请钉钉联系我"
        }
    }
}

struct Knock: Equatable {
    let ticket:String
    let started:TimeInterval
    var reply:DeskReply?
    static func isValid(_ value:String)->Bool {
        value.utf8.count==12 && value.utf8.allSatisfy{(48...57).contains($0)||(97...102).contains($0)}
    }
}

// The phone repeats the same random ticket until the current Mac user answers.
// Never interpret free text or a tap on the phone as a command or an approval.
struct Doorbell {
    private var board:DeskSign?
    private(set) var current:Knock?
    private var recent=[String:TimeInterval]()
    private var lastContact:TimeInterval=0
    private var lastRing:TimeInterval?
    var pending:Knock? {current?.reply == nil ? current : nil}
    private mutating func expire(_ now:TimeInterval) {
        recent=recent.filter{now-$0.value<180}
        if let knock=current, now-knock.started>=90 || now-lastContact>=6 || now<knock.started {current=nil}
    }
    mutating func frame(for sign:DeskSign?, now:TimeInterval)->String? {
        expire(now)
        if board != sign {current=nil;board=sign}
        guard sign != nil else {return nil}
        guard let knock=current else {return "ready"}
        return knock.ticket+":"+String(knock.reply?.rawValue ?? 0)
    }
    mutating func receive(_ receipt:Receipt, now:TimeInterval) {
        expire(now)
        guard receipt.confirms(board) else {return}
        guard let ticket=receipt.gauge?.ticket else {current=nil;return}
        if current?.ticket==ticket {lastContact=now;return}
        guard current==nil, recent[ticket]==nil, lastRing.map({now-$0>=15}) ?? true else{return}
        recent[ticket]=now
        lastRing=now;lastContact=now
        current=Knock(ticket:ticket,started:now)
    }
    mutating func answer(_ reply:DeskReply, ticket:String, now:TimeInterval) {
        expire(now)
        guard current?.ticket==ticket,current?.reply==nil else{return}
        current?.reply=reply
    }
}
