import Foundation
import SQLite3

// Deliberately disposable databases. The same Monitor object spans all the samples.
@main struct MonitorFixture {
    static func main() throws {
        let root=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at:root.appendingPathComponent("thread-writer-locks"),withIntermediateDirectories:true)
        defer {try? FileManager.default.removeItem(at:root)}
        func write(_ file:String, _ sql:String){
            var db:OpaquePointer?
            precondition(sqlite3_open(root.appendingPathComponent(file).path,&db)==SQLITE_OK)
            defer{sqlite3_close(db)}
            precondition(sqlite3_exec(db,sql,nil,nil,nil)==SQLITE_OK)
        }
        let ids=(0..<6).map{_ in UUID().uuidString},file="thread_history_1.sqlite"
        let state="state_5.sqlite"
        write(file,"CREATE TABLE thread_turns(thread_id TEXT,turn_id TEXT,status TEXT,started_at INTEGER,completed_at INTEGER,duration_ms INTEGER,rollout_ordinal INTEGER)")
        write(state,"CREATE TABLE threads(id TEXT,thread_source TEXT,source TEXT,archived INTEGER)")
        for i in ids.indices {
            let type=i==2 ? "guardian_review" : "user", source=i==3 ? "subagent" : "desktop"
            write(state,"INSERT INTO threads VALUES('\(ids[i])','\(type)','\(source)',\(i==4 ? 1:0))")
        }
        func finish(_ i:Int,_ n:Int,_ when:Int,_ status:String="completed"){
            write(file,"INSERT INTO thread_turns VALUES('\(ids[i])','row-\(n)','\(status)',\(when-80),\(when),80000,\(n))")
        }
        let m=Monitor(home:root)
        func expect(_ at:Int,_ n:Int,linger:Int=60){
            let s=m.sample(at:Double(at),linger:linger)
            precondition(s.state != .unknown && m.newWins==n,"unexpected count at \(at) expected \(n), got \(m.newWins)")
        }
        finish(0,1,997)
        expect(1000,0)
        finish(0,2,1001);finish(0,3,1001);finish(1,4,1001)
        finish(2,5,1001);finish(3,6,1001);finish(4,7,1001)
        finish(5,8,1001,"failed");finish(5,9,1001,"interrupted")
        expect(1002,3)
        expect(1003,0)
        expect(1035,0,linger:30)
        expect(1036,0,linger:900)
        finish(1,10,1037)
        expect(1038,1)
        expect(1039,0)
        expect(1999,0)
        print("Repeated, concurrent, archived, child, failed, interrupted, old and new completions passed")
    }
}
