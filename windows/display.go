package main

import (
	"fmt"
	"time"
)

type scene struct{ Name, ZH, EN string }

var scenes = []scene{
	{"idle", "挥挥手", "Wave"}, {"working", "敲键盘", "Typing"}, {"approval", "待审批", "Approval"},
	{"done", "完成撒花", "Confetti"}, {"fish", "偷偷钓鱼", "Fishing"}, {"caught", "被抓现行", "Caught!"},
	{"coffee", "喝口咖啡", "Coffee"}, {"study", "认真研究", "Glasses"}, {"hurry", "忙冒汗了", "Hurry"},
	{"overtime", "咖啡续杯", "Refill"}, {"failed", "抱抱键盘", "Keyboard hug"}, {"letter", "等你收信", "Letter"},
	{"remote", "远程加班", "Remote"}, {"nap", "打个盹", "Nap"},
}
var sizes = []int{124, 172, 228, 282}

type preferences struct {
	X, Y                                                         int32
	Placed, Hidden, Unpinned, Pass, NoCaption, LinkPhone, NoLoad bool
	Size, Read, Wins                                             int
}
type appearance struct {
	Action, Label string
	Dot           uint32
	Load          bool
	CPU, RAM      int
}
type display struct {
	Chinese                      bool
	Prefs                        preferences
	Current                      sample
	Demo, Response               string
	DemoEnd, ResponseEnd, IdleAt time.Time
}

func (d *display) L(zh, en string) string {
	if d.Chinese {
		return zh
	}
	return en
}
func (d *display) urgent() bool { return d.Current.State == "approval" || d.Current.Board != "" }
func (d *display) update(s sample, now time.Time) {
	if d.Current.State != s.State || d.Current.Board != s.Board {
		d.IdleAt = now
		d.Response = ""
	}
	d.Current = s
	if d.Prefs.Read > s.Wins {
		d.Prefs.Read = s.Wins
	}
	d.Prefs.Wins = s.Wins
	if d.urgent() {
		d.Demo = ""
		d.Response = ""
	}
}
func (d *display) rehearse(i int, now time.Time) {
	if i < 0 || i >= len(scenes) || d.urgent() {
		return
	}
	d.Prefs.Hidden = false
	d.Demo = scenes[i].Name
	d.DemoEnd = now.Add(12 * time.Second)
	d.Response = ""
}
func (d *display) touch(hold time.Duration, now time.Time) {
	if d.urgent() {
		return
	}
	if d.Demo != "" {
		d.Demo = ""
		d.Response = ""
		return
	}
	d.IdleAt = now
	d.ResponseEnd = now.Add(1940 * time.Millisecond)
	switch {
	case d.Current.State == "idle" && d.Prefs.Read < d.Prefs.Wins:
		d.Prefs.Read = d.Prefs.Wins
		d.Response = "read"
		d.ResponseEnd = now.Add(2450 * time.Millisecond)
	case d.Current.State == "running":
		d.Response = "patwork"
	case d.Current.State == "idle" || d.Current.State == "unknown":
		if hold >= 850*time.Millisecond {
			d.Response = "nap"
			d.ResponseEnd = now.Add(90 * time.Second)
		} else {
			d.Response = "pat"
		}
	}
}
func elapsed(n int) string {
	if n >= 3600 {
		return fmt.Sprintf("%d:%02d:%02d", n/3600, n/60%60, n%60)
	}
	return fmt.Sprintf("%02d:%02d", n/60, n%60)
}
func (d *display) live(now time.Time) (string, string) {
	s := d.Current
	L := d.L
	if s.State == "approval" {
		return "approval", L("待审批", "Approval")
	}
	if s.Board != "" {
		if s.Board == "office" {
			return "remote", L("远程办公中", "Remote")
		}
		return "remote", L("远程加班中", "Remote")
	}
	switch s.State {
	case "running":
		clip := "working"
		switch {
		case s.Seconds >= 3600:
			clip = "overtime"
		case s.Seconds >= 1800:
			clip = "hurry"
		case s.Seconds >= 900:
			clip = "study"
		case s.Seconds >= 300:
			clip = "coffee"
		}
		n := ""
		if s.Count > 1 {
			n = fmt.Sprintf("×%d", s.Count)
		}
		return clip, L("进行中", "Working") + n + "  " + elapsed(s.Seconds)
	case "done":
		n := ""
		if s.Seconds > 0 {
			n = "  " + elapsed(s.Seconds)
		}
		return "done", L("已完成", "Done") + n
	case "failed":
		return "failed", L("任务出错", "Failed")
	case "interrupted":
		return "offline", L("已中断", "Interrupted")
	case "offline":
		return "offline", L("连接断开", "Offline")
	case "idle":
		if m := d.Prefs.Wins - d.Prefs.Read; m > 0 {
			return "letter", fmt.Sprintf("%s  ×%d", L("待签收", "Mail"), m)
		}
		idle := now.Sub(d.IdleAt)
		if idle > 3*time.Minute && idle%(3*time.Minute) < 30*time.Second {
			return "nap", L("打盹中", "Napping")
		}
		return "idle", L("待机", "Idle")
	default:
		return "idle", L("陪伴模式", "No data")
	}
}
func (d *display) show(now time.Time) appearance {
	if !now.Before(d.DemoEnd) {
		d.Demo = ""
	}
	if !now.Before(d.ResponseEnd) {
		d.Response = ""
	}
	action, label := d.live(now)
	if d.Demo != "" {
		for _, x := range scenes {
			if x.Name == d.Demo {
				action = x.Name
				label = d.L("试玩 · "+x.ZH, "Demo · "+x.EN)
			}
		}
	}
	if d.Response != "" {
		action = d.Response
		if action == "nap" {
			label = d.L("打盹中", "Napping")
		}
		if action == "read" {
			label = d.L("已签收", "Received")
		}
	}
	if d.Prefs.NoCaption && d.Demo == "" && !d.urgent() && d.Current.State != "unknown" && action != "letter" {
		label = ""
	}
	dot := uint32(0x999dff)
	switch action {
	case "approval":
		dot = 0xff5555
	case "working", "coffee", "study", "hurry", "overtime", "caught", "patwork":
		dot = 0xffd249
	case "letter", "read", "done":
		dot = 0x55efa4
	case "remote":
		dot = 0xc598ff
	case "offline", "failed":
		dot = 0xb3b5c3
	}
	return appearance{action, label, dot, !d.Prefs.NoLoad, percentOrDash(d.Current.CPU), percentOrDash(d.Current.RAM)}
}
