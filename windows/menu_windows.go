package main

import (
	"time"
	"unsafe"
)

var createMenu = user.NewProc("CreatePopupMenu")
var appendMenu = user.NewProc("AppendMenuW")

func entry(menu, id uintptr, label string, check bool, enabled bool) {
	flags := uintptr(0)
	if check {
		flags |= 8
	}
	if !enabled {
		flags |= 3
	}
	appendMenu.Call(menu, flags, id, uintptr(unsafe.Pointer(utf(label))))
}
func child(menu, sub uintptr, label string) {
	appendMenu.Call(menu, 16, sub, uintptr(unsafe.Pointer(utf(label))))
}
func divider(menu uintptr) { appendMenu.Call(menu, 0x800, 0, 0) }
func (w *appWindow) popup() {
	if w.menuOpen {
		return
	}
	w.menuOpen = true
	defer func() { w.menuOpen = false }()
	c := &w.bridge
	c.Lock()
	ticket, via, board, ok := c.ticket, c.via, c.board, c.logOK
	c.Unlock()
	L := w.L
	menu, _, _ := createMenu.Call()
	defer user.NewProc("DestroyMenu").Call(menu)
	_, label := w.live(time.Now())
	entry(menu, 0, "XiaoYun   ·   "+label, false, false)
	if !ok && w.Current.State == "running" {
		entry(menu, 0, L("无法读取审批信号", "Approval signals unavailable"), false, false)
	}
	if ticket != "" {
		entry(menu, 0, L("工位有人找你", "Someone knocked"), false, false)
		entry(menu, 61, L("收到，马上联系你", "Got it, I'll be in touch"), false, true)
		entry(menu, 62, L("请稍等 5 分钟", "Give me 5 minutes"), false, true)
		entry(menu, 63, L("请钉钉联系我", "Contact me on DingTalk"), false, true)
	}
	divider(menu)
	visibility := L("隐藏小云", "Hide pet")
	if w.Prefs.Hidden {
		visibility = L("显示小云", "Show pet")
	}
	entry(menu, 1, visibility, false, w.trayOK)
	entry(menu, 2, L("始终置顶", "Always on top"), !w.Prefs.Unpinned, true)
	entry(menu, 3, L("显示状态文字", "Show status"), !w.Prefs.NoCaption, true)
	entry(menu, 6, L("显示主机负载 · CPU / 内存", "Show host CPU / RAM"), !w.Prefs.NoLoad, true)
	entry(menu, 4, L("鼠标穿透", "Click through"), w.Prefs.Pass, w.trayOK)
	entry(menu, 5, L("回到右下角", "Reset position"), false, true)
	size, _, _ := createMenu.Call()
	for i, v := range []string{L("小", "Small"), L("中", "Medium"), L("大", "Large"), L("特大", "Extra large")} {
		entry(size, uintptr(10+i), v, w.Prefs.Size == i, true)
	}
	child(menu, size, L("大小", "Size"))
	demos, _, _ := createMenu.Call()
	entry(demos, 20, L("返回实况", "Back to live"), false, true)
	divider(demos)
	for i, v := range scenes {
		entry(demos, uintptr(30+i), L(v.ZH, v.EN), w.Demo == v.Name, !w.urgent())
	}
	child(menu, demos, L("小剧场", "Try a scene"))
	divider(menu)
	link := L("连接 Pixel 3", "Connect Pixel 3")
	if w.Prefs.LinkPhone {
		if via == "" {
			via = L("等待 USB 配对或重连", "Waiting for USB or reconnect")
		}
		link += " · " + via
	}
	entry(menu, 50, link, w.Prefs.LinkPhone, true)
	signs, _, _ := createMenu.Call()
	for i, v := range []string{L("关闭", "Off"), L("远程办公中", "Working remotely"), L("远程加班中", "Remote overtime")} {
		entry(signs, uintptr(51+i), v, board == []string{"", "office", "overtime"}[i], true)
	}
	child(menu, signs, L("远程提示", "Desk sign"))
	divider(menu)
	entry(menu, 60, L("退出小云", "Quit XiaoYun"), false, true)
	var pos point
	readCursor.Call(uintptr(unsafe.Pointer(&pos)))
	user.NewProc("SetForegroundWindow").Call(w.handle)
	id, _, _ := user.NewProc("TrackPopupMenu").Call(menu, 0x102, uintptr(pos.X), uintptr(pos.Y), 0, w.handle, 0)
	post.Call(w.handle, 0, 0, 0)
	switch {
	case id == 1:
		w.Prefs.Hidden = !w.Prefs.Hidden
	case id == 2:
		w.Prefs.Unpinned = !w.Prefs.Unpinned
	case id == 3:
		w.Prefs.NoCaption = !w.Prefs.NoCaption
	case id == 4:
		w.Prefs.Pass = !w.Prefs.Pass
	case id == 5:
		w.Prefs.Pass = false
		w.Prefs.Hidden = false
	case id == 6:
		w.Prefs.NoLoad = !w.Prefs.NoLoad
		c.Lock()
		c.noLoad = w.Prefs.NoLoad
		c.snapshot.CPU, c.snapshot.RAM = nil, nil
		c.Unlock()
		w.Current.CPU, w.Current.RAM = nil, nil
	case id >= 10 && id <= 13:
		w.Prefs.Size = int(id - 10)
	case id == 20:
		w.Demo = ""
		w.Response = ""
	case id >= 30 && int(id) < 30+len(scenes):
		w.rehearse(int(id)-30, time.Now())
		w.began = time.Now()
	case id == 50:
		w.Prefs.LinkPhone = !w.Prefs.LinkPhone
		c.Lock()
		c.phone = w.Prefs.LinkPhone
		c.ticket = ""
		c.via = ""
		c.Unlock()
	case id >= 51 && id <= 53:
		c.Lock()
		c.board = []string{"", "office", "overtime"}[id-51]
		c.ticket = ""
		c.Unlock()
		w.sync()
	case id >= 61 && id <= 63:
		c.Lock()
		if c.ticket == ticket && ticket != "" {
			c.replyID = ticket
			c.reply = int(id - 60)
			c.ticket = ""
		}
		c.Unlock()
	case id == 60:
		post.Call(w.handle, 0x10, 0, 0)
		return
	default:
		return
	}
	w.apply(id == 5)
}
