//go:build darwin || linux

package main

import (
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// The build host runs the same read-only SQL against disposable fixtures.
type fixtureDB string

func (root fixtureDB) rows(file, sql string) ([][]string, error) {
	b, e := exec.Command("sqlite3", "-readonly", "-separator", "\t", filepath.Join(string(root), file), sql).Output()
	if e != nil {
		return nil, e
	}
	var out [][]string
	for _, r := range strings.Split(strings.TrimSuffix(string(b), "\n"), "\n") {
		if r != "" {
			out = append(out, strings.Split(r, "\t"))
		}
	}
	return out, nil
}
func TestDatabase(t *testing.T) {
	if _, e := exec.LookPath("sqlite3"); e != nil {
		t.Skip("sqlite3 not installed")
	}
	dir := t.TempDir()
	write := func(file, q string) {
		if out, e := exec.Command("sqlite3", filepath.Join(dir, file), q).CombinedOutput(); e != nil {
			t.Fatal(string(out))
		}
	}
	write(history, "CREATE TABLE thread_turns(thread_id TEXT,turn_id TEXT,status TEXT,started_at INTEGER,completed_at INTEGER,duration_ms INTEGER,rollout_ordinal INTEGER);INSERT INTO thread_turns VALUES('"+id1+"','a','inProgress',750,NULL,NULL,1),('"+id2+"','b','inProgress',998,NULL,NULL,2)")
	write(stateDB, "CREATE TABLE threads(id TEXT,thread_source TEXT,source TEXT,archived INTEGER);INSERT INTO threads VALUES('"+id1+"','user','desktop',0),('"+id2+"','user','desktop',1)")
	write(logDB, "CREATE TABLE logs(id INTEGER PRIMARY KEY,ts INTEGER,ts_nanos INTEGER,process_uuid TEXT,thread_id TEXT,target TEXT,feedback_log_body TEXT)")
	m := monitor{db: fixtureDB(dir)}
	s, ok := m.poll(time.Unix(1000, 0), 60)
	if !ok || s.State != "running" || s.Count != 1 || s.Seconds != 250 {
		t.Fatal(s)
	}
	write(logDB, "INSERT INTO logs VALUES(1,1001,0,'p','"+id1+"','codex_core::stream_events_utils','ToolCall: shell'),(2,1001,1,'p','','codex_app_server::outgoing_message','app-server event: item/started'),(3,1001,2,'p','','codex_app_server::outgoing_message','app-server event: thread/status/changed')")
	s, ok = m.poll(time.Unix(1002, 0), 60)
	if !ok || s.State != "approval" {
		t.Fatal(s)
	}
	write(logDB, "INSERT INTO logs VALUES(4,1003,0,'p','','codex_app_server::outgoing_message','app-server event: serverRequest/resolved')")
	s, ok = m.poll(time.Unix(1004, 0), 60)
	if !ok || s.State != "running" {
		t.Fatal(s)
	}
	write(history, "UPDATE thread_turns SET status='completed',completed_at=1005,duration_ms=255000")
	s, ok = m.poll(time.Unix(1006, 0), 60)
	if !ok || s.State != "done" || s.Wins != 1 || s.Seconds != 255 {
		t.Fatal(s)
	}
	write(history, "INSERT INTO thread_turns VALUES('"+id1+"','z','inProgress',1007,NULL,NULL,3),('"+id1+"','y','completed',1010,1012,2000,4)")
	s, ok = m.poll(time.Unix(1150, 0), 60)
	if !ok || s.State != "idle" {
		t.Fatal("stale", s)
	}
}
