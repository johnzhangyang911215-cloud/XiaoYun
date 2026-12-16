package main

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// The only data sent to the display. No commands, file names, titles or prompts.
type sample struct {
	State   string `json:"state"`
	Count   int    `json:"count"`
	Seconds int    `json:"seconds"`
	Wins    int    `json:"wins"`
	Board   string `json:"board,omitempty"`
	Door    string `json:"door,omitempty"`
	CPU     *int   `json:"cpu,omitempty"`
	RAM     *int   `json:"ram,omitempty"`
}

const (
	history = "thread_history_1.sqlite"
	stateDB = "state_5.sqlite"
	logDB   = "logs_2.sqlite"
)

type source interface {
	rows(file, sql string) ([][]string, error)
}

var uuid = regexp.MustCompile("^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$")

func number(s string) int { v, _ := strconv.Atoi(s); return v }

type monitor struct {
	db               source
	seen             map[string]int
	last, lost, wins int
	previous         map[string]bool
	logs             approvalLog
}
type event struct {
	thread, kind string
	at           float64
}
type stream struct {
	tool, opened, prior event
	pending             map[string]float64
	last                float64
}
type approvalLog struct {
	cursor  int
	streams map[string]*stream
}

func (a *approvalLog) accept(key string, e event) {
	if a.streams == nil {
		a.streams = map[string]*stream{}
	}
	s := a.streams[key]
	if s == nil {
		s = &stream{pending: map[string]float64{}}
		a.streams[key] = s
	}
	s.last = e.at
	switch e.kind {
	case "tool", "question":
		s.tool = e
	case "open":
		s.opened = event{}
		if e.at >= s.tool.at && e.at-s.tool.at < 15 {
			s.opened = s.tool
		}
		s.tool = event{}
	case "flag":
		tool := s.tool
		if s.prior.kind == "open" && e.at-s.prior.at < 1.5 && s.opened.kind == "tool" {
			tool = s.opened
		} else if e.at-tool.at >= 1.5 || s.prior.kind == "resolved" {
			tool = event{}
		}
		if tool.kind == "tool" && tool.thread != "" {
			s.pending[tool.thread] = e.at
		}
		s.tool = event{}
		s.opened = event{}
	case "resolved":
		if len(s.pending) == 1 {
			clear(s.pending)
		}
		s.tool = event{}
		s.opened = event{}
	case "decision", "progress":
		delete(s.pending, e.thread)
	case "turnStart", "turnEnd", "unload":
		for id, at := range s.pending {
			if e.at-at <= .45 {
				delete(s.pending, id)
			}
		}
		s.tool = event{}
		s.opened = event{}
	case "close":
		s.opened = event{}
	}
	switch e.kind {
	case "tool", "question", "progress", "decision":
	default:
		s.prior = e
	}
}
func (a *approvalLog) waiting(active map[string]int, now float64) bool {
	any := false
	for k, s := range a.streams {
		for id, at := range s.pending {
			start, ok := active[id]
			if !ok || at < float64(start) || at > now+2 {
				delete(s.pending, id)
				continue
			}
			if now-at >= .45 {
				any = true
			}
		}
		if len(s.pending) == 0 && now-s.last > 60 {
			delete(a.streams, k)
		}
	}
	return any
}

// Classify inside SQLite; the rows API cannot return a diagnostic body.
const logSignals = `
WITH signals AS (
 SELECT id, ts, ts_nanos, process_uuid, thread_id,
 CASE
 WHEN target='codex_app_server::outgoing_message' THEN CASE
 WHEN instr(feedback_log_body,'app-server event: thread/status/changed')>0 THEN 'flag'
 WHEN instr(feedback_log_body,'app-server event: item/started')>0 THEN 'open'
 WHEN instr(feedback_log_body,'app-server event: item/completed')>0 THEN 'close'
 WHEN instr(feedback_log_body,'app-server event: serverRequest/resolved')>0 THEN 'resolved'
 WHEN instr(feedback_log_body,'app-server event: turn/started')>0 THEN 'turnStart'
 WHEN instr(feedback_log_body,'app-server event: turn/completed')>0 THEN 'turnEnd'
 WHEN instr(feedback_log_body,'app-server event: thread/closed')>0 THEN 'unload' END
 WHEN target='codex_core::stream_events_utils' AND instr(feedback_log_body,'ToolCall: ')>0 THEN
 CASE WHEN instr(feedback_log_body,'request_user_input')>0 OR instr(feedback_log_body,'ToolCall: message_user')>0 THEN 'question' ELSE 'tool' END
 WHEN target='codex_core::session::handlers' AND (instr(feedback_log_body,'op=ExecApproval')>0 OR instr(feedback_log_body,'op=PermissionsApproval')>0 OR instr(feedback_log_body,'op=PatchApproval')>0) THEN 'decision'
 WHEN target='codex_core::session::turn' AND instr(feedback_log_body,'model_needs_follow_up=')>0 THEN 'progress'
 END AS kind FROM logs WHERE id>%d AND id<=%d AND ts>=%d
 AND target IN ('codex_app_server::outgoing_message','codex_core::stream_events_utils','codex_core::session::handlers','codex_core::session::turn')
) SELECT ts,ts_nanos,process_uuid,thread_id,kind FROM signals WHERE kind IS NOT NULL ORDER BY id`

func (a *approvalLog) read(db source, active map[string]int, now float64) (bool, bool) {
	if len(active) == 0 {
		*a = approvalLog{}
		return false, true
	}
	rows, err := db.rows(logDB, "SELECT IFNULL(MAX(id),0) FROM logs")
	if err != nil || len(rows) != 1 || len(rows[0]) != 1 {
		return false, false
	}
	top := number(rows[0][0])
	if top < a.cursor {
		*a = approvalLog{}
	}
	if top > a.cursor {
		first := int(now)
		for _, v := range active {
			first = min(first, v)
		}
		items, err := db.rows(logDB, fmt.Sprintf(logSignals, a.cursor, top, first-1))
		if err != nil {
			return false, false
		}
		for _, r := range items {
			if len(r) == 5 {
				a.accept(r[2], event{r[3], r[4], float64(number(r[0])) + float64(number(r[1]))/1e9})
			}
		}
		a.cursor = top
	}
	return a.waiting(active, now), true
}

type threadMeta struct{ valid, visible bool }

func (m *monitor) poll(at time.Time, linger int) (sample, bool) {
	unknown := sample{State: "unknown", Wins: m.wins}
	now := int(at.Unix())
	if linger < 1 || linger > 900 {
		linger = 60
	}
	turns, e := m.db.rows(history, fmt.Sprintf(
		"SELECT thread_id,turn_id,status,started_at,completed_at,duration_ms FROM thread_turns t WHERE (status='inProgress' AND NOT EXISTS (SELECT 1 FROM thread_turns recent WHERE recent.thread_id=t.thread_id AND recent.rollout_ordinal>t.rollout_ordinal)) OR completed_at>=%d ORDER BY rollout_ordinal DESC", now-max(linger+5, 90)))
	if e != nil {
		return unknown, false
	}
	ids := map[string]bool{}
	for _, r := range turns {
		if len(r) == 6 && uuid.MatchString(r[0]) {
			ids[r[0]] = true
		}
	}
	meta := map[string]threadMeta{}
	if len(ids) > 0 {
		args := make([]string, 0, len(ids))
		for id := range ids {
			args = append(args, "'"+id+"'")
		} // UUID allow-list only
		metadata, err := m.db.rows(stateDB, "SELECT id,archived,coalesce(thread_source,'user'),CASE WHEN source LIKE '%subagent%' THEN 1 ELSE 0 END FROM threads WHERE id IN ("+strings.Join(args, ",")+")")
		if err != nil {
			return unknown, false
		}
		for _, r := range metadata {
			if len(r) == 4 {
				meta[r[0]] = threadMeta{r[1] == "0", r[3] == "0" && r[2] != "subagent" && r[2] != "guardian_review" && r[2] != "memory_consolidation"}
			}
		}
	}
	if m.seen == nil || now < m.last-5 {
		m.last = 0
		m.seen = map[string]int{}
		m.logs = approvalLog{}
	}
	for k, end := range m.seen {
		if now-end > 120 {
			delete(m.seen, k)
		}
	}
	active := map[string]int{}
	current, terminal, visited := map[string]bool{}, map[string]bool{}, map[string]bool{}
	first, last, duration := now, 0, 0
	result := "idle"
	for _, r := range turns {
		if len(r) != 6 {
			continue
		}
		id, turn, status := r[0], r[1], r[2]
		v := meta[id]
		if !v.valid {
			continue
		}
		key := id + "/" + turn
		start, end := number(r[3]), number(r[4])
		if start <= 0 {
			start = now
		}
		if status == "completed" && v.visible && turn != "" && end >= now-90 && end <= now+5 {
			if _, ok := m.seen[key]; !ok && m.last != 0 && end >= m.last-3 {
				m.wins = min(2147483647, m.wins+1)
			}
			m.seen[key] = end
		}
		if visited[id] {
			continue
		}
		visited[id] = true
		if status == "inProgress" {
			// Windows has no F_GETLK. Respect the latest turn and reject old orphan rows.
			if start > now+5 || start < now-86400 {
				continue
			}
			active[id] = start
			if v.visible {
				current[key] = true
				first = min(start, first)
			}
		} else if v.visible && end > 0 && end <= now+5 {
			terminal[key] = true
			if end > last {
				last = end
				duration = (number(r[5]) + 500) / 1000
				if duration <= 0 {
					duration = max(0, end-start)
				}
				switch status {
				case "completed":
					result = "done"
				case "failed":
					result = "failed"
				case "interrupted", "cancelled", "canceled":
					result = "interrupted"
				default:
					result = "unknown"
				}
			}
		}
	}
	m.last = now
	if len(current) > 0 {
		m.lost = 0
	} else {
		for key := range m.previous {
			if !terminal[key] {
				m.lost = now
			}
		}
	}
	m.previous = current
	pending, logOK := m.logs.read(m.db, active, float64(at.UnixMilli())/1000)
	s := sample{State: "idle", Wins: m.wins}
	switch {
	case pending:
		s.State = "approval"
		s.Count = max(1, len(current))
	case len(current) > 0:
		s.State = "running"
		s.Count = len(current)
		s.Seconds = max(0, now-first)
	case m.lost > 0 && now-m.lost < linger && last < m.lost-1:
		s.State = "interrupted"
	case last > 0 && now-last < linger:
		s.State = result
		if result == "done" {
			s.Seconds = duration
			s.Count = 1
		}
	}
	return s, logOK
}
