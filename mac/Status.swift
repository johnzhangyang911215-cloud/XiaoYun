import Foundation
import Darwin
import SQLite3

enum LampState: String, Codable {
    case idle, running, approval, done, interrupted, failed, unknown, offline
    var text: String {
        switch self {
        case .idle: return "待机"
        case .running: return "进行中"
        case .approval: return "待审批"
        case .done: return "已完成"
        case .interrupted: return "已中断"
        case .failed: return "任务出错"
        case .unknown: return "Codex 状态不可用"
        case .offline: return "等待连接"
        }
    }
}

struct Sample: Codable, Equatable {
    var state: LampState
    var count = 0
    var seconds = 0
    // A one-frame greeting from the menu. Never part of a monitor sample.
    var pat:Bool? = nil
    var board:DeskSign? = nil
    var wins:Int? = nil
    var door:String? = nil
    var cpu:Int? = nil
    var ram:Int? = nil
    var acceptsPat:Bool { board == nil && (state == .idle || state == .running || state == .done) }
    static let missing = Sample(state: .unknown)
    var wire: Data { (try? JSONEncoder().encode(self)) ?? Data("{\"state\":\"unknown\"}".utf8) }
}

struct Turn {
    var thread: String
    var turn: String
    var status: String
    var started: Int
    var ended: Int
    var duration: Int
    var held: Bool
    var visible: Bool
}

enum ReadFailure: Error { case unavailable, schema, busy }

/// Opens existing SQLite files strictly read-only. No copying, journal changes or content queries.
final class Database {
    private var db: OpaquePointer?
    private let file: URL
    private var inode: UInt64 = 0
    init(_ url: URL) { file = url }
    deinit { close() }
    private func close() {
        if let h = db { sqlite3_close_v2(h) }
        db = nil
    }
    func connect() throws {
        var attr = stat()
        guard stat(file.path, &attr) == 0 else { close(); throw ReadFailure.unavailable }
        if db != nil && attr.st_ino == inode { return }
        close()
        guard sqlite3_open_v2(file.path,&db,SQLITE_OPEN_READONLY|SQLITE_OPEN_NOMUTEX,nil)==SQLITE_OK else {
            close(); throw ReadFailure.unavailable
        }
        inode = attr.st_ino
        sqlite3_busy_timeout(db, 160)
    }
    func rows(_ sql: String, _ args: [String] = []) throws -> [[String]] {
        try connect()
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(db,sql,-1,&stmt,nil) == SQLITE_OK else { throw ReadFailure.schema }
        defer { sqlite3_finalize(stmt) }
        for (index,s) in args.enumerated() {
            guard sqlite3_bind_text(stmt,Int32(index+1),s,-1,unsafeBitCast(-1,to:sqlite3_destructor_type.self))==SQLITE_OK else { throw ReadFailure.schema }
        }
        var arr = [[String]]()
        while true {
            let r = sqlite3_step(stmt)
            if r==SQLITE_DONE { break }
            guard r==SQLITE_ROW else { throw ReadFailure.busy }
            var values=[String]()
            for c in 0..<sqlite3_column_count(stmt) {
                values.append(sqlite3_column_text(stmt,c).map{String(cString:$0)} ?? "")
            }
            arr.append(values)
        }
        return arr
    }
}

/// F_GETLK only queries the writer's lock. An abandoned file alone is not a running Codex job.
func hasWriter(_ url: URL) -> Bool {
    let fd = open(url.path, O_RDONLY | O_NOFOLLOW | O_CLOEXEC)
    guard fd >= 0 else { return false }
    defer { Darwin.close(fd) }
    var lock=flock(l_start:0,l_len:0,l_pid:0,l_type:Int16(F_WRLCK),l_whence:Int16(SEEK_SET))
    return fcntl(fd,F_GETLK,&lock) == 0 && lock.l_type != Int16(F_UNLCK)
}

struct Trace {
    var process: String
    var thread: String
    var event: String
    var at: Double
}

/// The desktop owns a private stdio channel. In its diagnostic DB status changes are
/// recorded without the flag value. Match the observed lifecycle around a tool instead
/// of treating every change, every permission policy or a long silence as an approval.
struct ApprovalTracker {
    struct Stream {
        var tool: Trace?
        var opened: Trace?
        var prior: Trace?
        var pending = [String:Double]()
        var last = 0.0
    }
    private var streams = [String: Stream]()
    mutating func accept(_ x: Trace) {
        var s = streams[x.process] ?? Stream()
        s.last = x.at
        switch x.event {
        case "tool", "question":
            s.tool = x
        case "open":
            if let tool=s.tool, x.at-tool.at >= 0, x.at-tool.at < 15 { s.opened=tool }
            else { s.opened=nil }
            s.tool=nil
        case "flag":
            // A request follows an item start. A turn start/end can also emit "flag",
            // and is discarded by the lifecycle event that follows it.
            if let prev=s.prior, prev.event=="open", x.at-prev.at < 1.5,
               let tool=s.opened,tool.event=="tool",!tool.thread.isEmpty {
                s.pending[tool.thread]=x.at
            } else if let tool=s.tool, tool.event=="tool", x.at-tool.at < 1.5, !tool.thread.isEmpty,
                      s.prior?.event != "resolved" {
                s.pending[tool.thread]=x.at
            }
            s.tool=nil; s.opened=nil
        case "resolved":
            // The global event has no thread ID. With concurrent approvals, rely on
            // the following per-thread decision or progress instead of clearing a different one.
            if s.pending.count==1 { s.pending.removeAll() }
            s.opened=nil; s.tool=nil
        case "decision","progress":
            s.pending.removeValue(forKey:x.thread)
        case "turnStart","turnEnd","unload":
            s.pending = s.pending.filter { x.at-$0.value > 0.45 }
            s.opened=nil; s.tool=nil
        case "close":
            s.opened=nil
        default: break
        }
        if x.event != "tool" && x.event != "question" && x.event != "progress" && x.event != "decision" { s.prior=x }
        streams[x.process]=s
    }
    mutating func waiting(_ active: [String:Int], now: Double) -> Set<String> {
        var result=Set<String>()
        for id in Array(streams.keys) {
            guard var s=streams[id] else { continue }
            s.pending = s.pending.filter{ (thread,at) in
                guard let start=active[thread] else { return false }
                return at>=Double(start) && at<=now+2
            }
            for (thread,at) in s.pending where now-at>=0.45 { result.insert(thread) }
            if s.pending.isEmpty && now - s.last > 60 { streams.removeValue(forKey:id) }
            else { streams[id]=s }
        }
        return result
    }
}

final class Approvals {
    private let logs: Database
    private var cursor: Int64 = 0
    private var tracker = ApprovalTracker()
    init(_ file: URL) { logs = Database(file) }
    func read(_ active: [String:Int], time: Double) throws -> Set<String> {
        if active.isEmpty { tracker=ApprovalTracker(); cursor=0; return [] }
        let top=Int64(try logs.rows("SELECT IFNULL(max(id),0) FROM logs").first?.first ?? "") ?? 0
        if cursor > top { cursor=0; tracker=ApprovalTracker() }
        if top != cursor {
            let earliest = active.values.min() ?? Int(time)
            // SQLite returns only classified event names. No commands, arguments, user
            // messages or completion text are returned by this query.
            let sql="""
              WITH signals AS (
                SELECT id,ts,ts_nanos,process_uuid,thread_id,
                  CASE
                    WHEN target='codex_app_server::outgoing_message' THEN
                      CASE
                        WHEN feedback_log_body LIKE '%app-server event: thread/status/changed%' THEN 'flag'
                        WHEN feedback_log_body LIKE '%app-server event: item/started%' THEN 'open'
                        WHEN feedback_log_body LIKE '%app-server event: item/completed%' THEN 'close'
                        WHEN feedback_log_body LIKE '%app-server event: serverRequest/resolved%' THEN 'resolved'
                        WHEN feedback_log_body LIKE '%app-server event: turn/started%' THEN 'turnStart'
                        WHEN feedback_log_body LIKE '%app-server event: turn/completed%' THEN 'turnEnd'
                        WHEN feedback_log_body LIKE '%app-server event: thread/closed%' THEN 'unload'
                      END
                    WHEN target='codex_core::stream_events_utils' AND instr(feedback_log_body,'ToolCall: ')>0 THEN
                      CASE WHEN instr(feedback_log_body,'request_user_input')>0
                                 OR instr(feedback_log_body,'ToolCall: message_user')>0
                           THEN 'question' ELSE 'tool' END
                    WHEN target='codex_core::session::handlers' AND
                      (instr(feedback_log_body,'op=ExecApproval')>0 OR instr(feedback_log_body,'op=PatchApproval')>0
                       OR instr(feedback_log_body,'op=PermissionsApproval')>0) THEN 'decision'
                    WHEN target='codex_core::session::turn' AND instr(feedback_log_body,'model_needs_follow_up=')>0 THEN 'progress'
                  END AS kind
                FROM logs WHERE id>\(cursor) AND id<=\(top) AND ts>=\(earliest-1)
                AND target IN ('codex_app_server::outgoing_message','codex_core::stream_events_utils',
                               'codex_core::session::handlers','codex_core::session::turn')
              ) SELECT ts,ts_nanos,process_uuid,thread_id,kind FROM signals WHERE kind IS NOT NULL ORDER BY id
              """
            for v in try logs.rows(sql) {
                tracker.accept(Trace(process:v[2],thread:v[3],event:v[4],at:(Double(v[0]) ?? 0)+(Double(v[1]) ?? 0)/1e9))
            }
            cursor=top
        }
        return tracker.waiting(active,now:time)
    }
}

struct LampLogic {
    private var previous = Set<String>()
    private var lostAt: Int?
    mutating func select(_ turns:[Turn], approvals:Set<String>, now:Int, linger:Int) -> Sample {
        let working = turns.filter { $0.status=="inProgress" && $0.held }
        let foreground = working.filter(\.visible)
        let pending = working.filter {approvals.contains($0.thread)}
        let ids = Set(foreground.map(\.turn))
        let terminals = turns.filter{$0.visible && $0.status != "inProgress" && $0.ended>0 && $0.ended<=now+5}
        let priorEnded = Set(terminals.map(\.turn))
        if !previous.subtracting(ids).subtracting(priorEnded).isEmpty && ids.isEmpty { lostAt=now }
        if !ids.isEmpty { lostAt=nil }
        previous=ids
        if !pending.isEmpty {
            return Sample(state:.approval,count:max(1,foreground.count),seconds:0)
        }
        if let first=foreground.map(\.started).min() {
            return Sample(state:.running,count:foreground.count,seconds:max(0,now-first))
        }
        let last=terminals.max{$0.ended<$1.ended}
        if let lost=lostAt, (last?.ended ?? 0)<lost-1, now-lost<linger { return Sample(state:.interrupted) }
        if let end=last, now-end.ended<linger {
            let seconds=end.duration>0 ? (end.duration+500)/1000 : max(0,end.ended-end.started)
            switch end.status {
            case "completed": return Sample(state:.done,count:1,seconds:seconds)
            case "failed": return Sample(state:.failed)
            case "interrupted","cancelled","canceled": return Sample(state:.interrupted)
            default: return .missing
            }
        }
        return Sample(state:.idle)
    }
}

final class Monitor {
    let home: URL
    private let history: Database
    private let state: Database
    private let approvals: Approvals
    private var logic = LampLogic()
    private var tally = SuccessTally()
    private(set) var newWins = 0
    private(set) var logOK = true
    init(home:URL) {
        self.home=home
        history=Database(home.appendingPathComponent("thread_history_1.sqlite"))
        state=Database(home.appendingPathComponent("state_5.sqlite"))
        approvals=Approvals(home.appendingPathComponent("logs_2.sqlite"))
    }
    func sample(at time: Double = Date().timeIntervalSince1970, linger: Int = 60) -> Sample {
        let now=Int(time)
        newWins=0
        do {
            let locks=home.appendingPathComponent("thread-writer-locks",isDirectory:true)
            guard FileManager.default.fileExists(atPath:locks.path) else { return .missing }
            let rows=try history.rows("""
              SELECT thread_id,turn_id,status,started_at,completed_at,duration_ms
              FROM thread_turns WHERE status='inProgress' OR completed_at>=\(now-max(linger+5,90))
              ORDER BY rollout_ordinal DESC
              """)
            var turns=[Turn](), seen=Set<String>()
            var completed=[(String,Int)](), metadata=[String:[String]]()
            for r in rows {
                let tid=r[0]
                guard UUID(uuidString:tid) != nil else { continue }
                let end=Int(r[4]) ?? 0
                if metadata[tid]==nil {
                    metadata[tid]=try state.rows("""
                        SELECT archived,coalesce(thread_source,'user'),CASE WHEN source LIKE '%subagent%' THEN 1 ELSE 0 END
                        FROM threads WHERE id=?
                        """,[tid]).first ?? []
                }
                guard let meta=metadata[tid],meta.count==3,meta[0]=="0" else {continue}
                let visible=meta[2]=="0" && !["subagent","guardian_review","memory_consolidation"].contains(meta[1])
                if visible,r[2]=="completed",end>=now-90,!r[1].isEmpty {completed.append((tid+"#"+r[1],end))}
                guard !seen.contains(tid), r[2]=="inProgress" || end>=now-linger-5 else {continue}
                seen.insert(tid)
                let held = r[2]=="inProgress" && hasWriter(locks.appendingPathComponent(tid+".lock"))
                if r[2]=="inProgress" && !held { continue }
                if r[2]=="inProgress" {
                    let latest=try history.rows("SELECT turn_id FROM thread_turns WHERE thread_id=? ORDER BY rollout_ordinal DESC LIMIT 1",[tid])
                    guard latest.first?.first == r[1] else { continue }
                }
                turns.append(Turn(thread:tid,turn:r[1],status:r[2],started:Int(r[3]) ?? now,ended:Int(r[4]) ?? 0,
                                  duration:Int(r[5]) ?? 0,held:held,visible:visible))
            }
            let active = Dictionary(uniqueKeysWithValues:turns.filter(\.held).map{($0.thread,$0.started)})
            var pending=Set<String>()
            do { pending=try approvals.read(active,time:time); logOK=true }
            catch { logOK=false }
            newWins=tally.update(completed,now:now)
            return logic.select(turns,approvals:pending,now:now,linger:linger)
        } catch { return .missing }
    }
}
