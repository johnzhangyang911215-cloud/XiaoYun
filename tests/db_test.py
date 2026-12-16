"""End-to-end read-only fixture on the same macOS filesystem. No real Codex data."""
from pathlib import Path
import fcntl, json, os, sqlite3, subprocess, tempfile, time, uuid
from contextlib import closing

case = 0
exe = Path(__file__).resolve().parent.parent / "dist/Codex 状态灯.app/Contents/MacOS/CodexLight"

def read(home, state):
    global case
    r=subprocess.run([str(exe),"--read-status"],env={**os.environ,"CODEX_HOME":str(home)},capture_output=True,text=True,timeout=10)
    sample=json.loads(r.stdout)
    assert sample['state']==state,(state,sample,r.stderr)
    assert set(sample)=={'state','count','seconds'}
    case+=1
    return sample

with tempfile.TemporaryDirectory() as temp:
    folder=Path(temp)
    read(folder,"unknown")
    locks=folder/'thread-writer-locks'
    locks.mkdir()
    with closing(sqlite3.connect(folder/"thread_history_1.sqlite")) as h,closing(sqlite3.connect(folder/"state_5.sqlite")) as s,closing(sqlite3.connect(folder/"logs_2.sqlite")) as l:
        for db in [h,s,l]: db.execute("pragma journal_mode=wal")
        h.execute('CREATE TABLE thread_turns(thread_id TEXT, turn_id TEXT,status TEXT,started_at INTEGER, completed_at INTEGER, duration_ms INTEGER, rollout_ordinal INTEGER)')
        s.execute('CREATE TABLE threads(id TEXT,thread_source TEXT,source TEXT,archived INTEGER)')
        l.execute('CREATE TABLE logs(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, ts_nanos INTEGER, process_uuid TEXT,thread_id TEXT,target TEXT,feedback_log_body TEXT)')
        now=int(time.time())
        tid=str(uuid.uuid4())
        s.execute("INSERT INTO threads VALUES(?,'user','vscode',0)",(tid,)); s.commit()
        h.execute("INSERT INTO thread_turns VALUES(?,'one','inProgress',?,NULL,NULL,1)",(tid,now-20)); h.commit()
        read(folder,'idle')
        with (locks/(tid+'.lock')).open('w') as writer:
            read(folder,'idle')
            fcntl.flock(writer,fcntl.LOCK_EX|fcntl.LOCK_NB)
            assert read(folder,'running')['count']==1
            def trace(kind,ns,thread=None,tool=None):
                target='codex_core::stream_events_utils' if tool else 'codex_app_server::outgoing_message'
                msg=('ToolCall: '+tool+' thread_id='+tid) if tool else ('app-server event: '+kind+' targeted_connections=1')
                l.execute("INSERT INTO logs(ts,ts_nanos,process_uuid,thread_id,target,feedback_log_body) VALUES(?,?,?,?,?,?)",(now-5,ns,'test',thread,target,msg))
            trace('',1,tid,'exec_command')
            trace('item/started',2)
            trace('thread/status/changed',3)
            l.commit()
            read(folder,'approval')
            trace('serverRequest/resolved',4);trace('thread/status/changed',5);trace('item/completed',6)
            l.commit()
            read(folder,'running')
            s.execute("UPDATE threads SET archived=1");s.commit();read(folder,'idle')
            s.execute("UPDATE threads SET archived=0");s.commit()
            h.execute("UPDATE thread_turns SET status='completed', completed_at=?,duration_ms=19500",(now,));h.commit()
            assert read(folder,'done')['seconds']==20
            h.execute("UPDATE thread_turns SET status='interrupted'");h.commit();read(folder,'interrupted')
            h.execute("UPDATE thread_turns SET status='failed'");h.commit();read(folder,'failed')
            h.execute("UPDATE thread_turns SET status='completed',completed_at=?",(now-1600,));h.commit();read(folder,'idle')
            h.execute("UPDATE thread_turns SET status='inProgress',completed_at=NULL");h.execute("INSERT INTO thread_turns VALUES(?,'two','completed',?,?,10000,2)",(tid,now-1900,now-1800));h.commit()
            read(folder,'idle')
            for db in [h,s,l]:
                assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
print(case,'database checks passed')
