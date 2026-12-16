package main

import (
	"errors"
	"strings"
	"testing"
	"time"
)

const id1 = "10000000-0000-0000-0000-000000000001"
const id2 = "10000000-0000-0000-0000-000000000002"

type mock struct {
	turns, events [][]string
	broken        bool
}

func (f *mock) rows(file, sql string) ([][]string, error) {
	switch file {
	case history:
		return f.turns, nil
	case stateDB:
		return [][]string{{id1, "0", "user", "0"}, {id2, "0", "user", "0"}}, nil
	case logDB:
		if f.broken {
			return nil, errors.New("no logs")
		}
		if strings.Contains(sql, "MAX(id)") {
			return [][]string{{"3"}}, nil
		}
		return f.events, nil
	}
	return nil, errors.New("unexpected DB")
}
func TestMonitor(t *testing.T) {
	f := &mock{}
	m := monitor{db: f}
	verify := func(at int64, state string, n, wins int) {
		t.Helper()
		s, _ := m.poll(time.Unix(at, 0), 60)
		if s.State != state || s.Count != n || s.Wins != wins {
			t.Fatal(at, state, s)
		}
	}
	verify(10000, "idle", 0, 0)
	f.turns = [][]string{{id1, "a", "inProgress", "10001", "0", "0"}, {id2, "b", "inProgress", "10002", "0", "0"}}
	f.events = [][]string{{"10003", "0", "p1", id1, "tool"}, {"10003", "50000", "p1", "", "open"}, {"10003", "100000", "p1", "", "flag"}}
	verify(10004, "approval", 2, 0)
	m.logs.accept("p1", event{id1, "decision", 10005})
	verify(10005, "running", 2, 0)
	f.turns[0][2] = "completed"
	f.turns[0][4] = "10006"
	verify(10006, "running", 1, 1)
	verify(10007, "running", 1, 1)
	f.turns[1][2] = "completed"
	f.turns[1][4] = "10008"
	verify(10009, "done", 1, 2)
	verify(10010, "done", 1, 2)
	verify(10068, "idle", 0, 2)
	f.turns = [][]string{{id1, "z", "failed", "10067", "10069", "2000"}}
	verify(10070, "failed", 0, 2)
	f.turns = [][]string{{id1, "c", "inProgress", "10072", "0", "0"}}
	f.broken = true
	verify(10073, "running", 1, 2)
	f.turns = nil
	verify(10074, "interrupted", 0, 2)
	verify(10135, "idle", 0, 2)
	f.turns = [][]string{{id1, "old", "inProgress", "1", "0", "0"}}
	verify(90000, "idle", 0, 2)
}
