//go:build windows

package main

import (
	"encoding/json"
	"golang.org/x/sys/windows"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"time"
	"unsafe"
)

const (
	trayEvent     = 0x8001
	receivedEvent = 0x8002
	restoreEvent  = 0x8003
	layerStyle    = 0x80000 | 0x80 | 0x8000000 // layered, tool window, non-activating
)

var kernel = windows.NewLazySystemDLL("kernel32.dll")
var notify = windows.NewLazySystemDLL("shell32.dll").NewProc("Shell_NotifyIconW")
var defWindow = user.NewProc("DefWindowProcW")
var post = user.NewProc("PostMessageW")
var reposition = user.NewProc("SetWindowPos")
var readCursor = user.NewProc("GetCursorPos")
var readRect = user.NewProc("GetWindowRect")
var showWindow = user.NewProc("ShowWindow")
var getMessage = user.NewProc("GetMessageW")
var dispatchMessage = user.NewProc("DispatchMessageW")
var translateMessage = user.NewProc("TranslateMessage")
var taskbarRestart uintptr

type windowClass struct {
	Size, Style                        uint32
	Proc                               uintptr
	ExtraClass, ExtraWindow            int32
	Instance, Icon, Cursor, Background uintptr
	Menu, Name                         *uint16
	SmallIcon                          uintptr
}
type message struct {
	Window  uintptr
	Message uint32
	W, L    uintptr
	Time    uint32
	Point   point
	Private uint32
}
type monitorInfo struct {
	Size       uint32
	Full, Work rect
	Flags      uint32
}
type trayData struct {
	Size                uint32
	Window              uintptr
	ID, Flags, Callback uint32
	Icon                uintptr
	Tip                 [128]uint16
	State, StateMask    uint32
	Info                [256]uint16
	Timeout             uint32
	Title               [64]uint16
	InfoFlags           uint32
	GUID                [16]byte
	Balloon             uintptr
}
type appWindow struct {
	display
	sheet                    library
	surface                  surface
	bridge                   connection
	root                     string
	handle, icon             uintptr
	last                     appearance
	lastFrame                int
	scale                    float64
	began, down              time.Time
	cursor, origin           point
	moving, menuOpen, trayOK bool
	announced                string
}

var app appWindow

func utf(s string) *uint16 { p, _ := windows.UTF16PtrFromString(s); return p }
func put(dst []uint16, s string) {
	u, _ := windows.UTF16FromString(s)
	copy(dst, u)
	dst[len(dst)-1] = 0
}
func (w *appWindow) save() {
	b, _ := json.Marshal(w.Prefs)
	_ = writeFile(w.root, "display.json", b)
}
func (w *appWindow) tray(op uintptr, ring bool) bool {
	n := trayData{Window: w.handle, ID: 1, Icon: w.icon, Callback: trayEvent, Flags: 7}
	n.Size = uint32(unsafe.Sizeof(n))
	put(n.Tip[:], "XiaoYun · "+w.L("小云 · 右键打开菜单", "Right-click for options"))
	if ring {
		n.Flags |= 16
		n.InfoFlags = 1
		put(n.Title[:], w.L("小云 · 工位有人找你", "XiaoYun · Someone knocked"))
		put(n.Info[:], w.L("点这里或右键小云，选择一句话回复。", "Click here or right-click the pet to reply."))
	}
	ok, _, _ := notify.Call(op, uintptr(unsafe.Pointer(&n)))
	return ok != 0
}
func (w *appWindow) sync() {
	c := &w.bridge
	c.Lock()
	s, id := c.snapshot, c.ticket
	s.Board = c.board
	c.Unlock()
	before := w.Prefs
	w.update(s, time.Now())
	if w.Prefs != before {
		w.save()
	}
	if id != "" && id != w.announced {
		w.tray(1, true)
	}
	w.announced = id
	w.paint(false)
}
func (w *appWindow) paint(force bool) {
	if w.Prefs.Hidden || w.surface.dc == 0 {
		return
	}
	t := time.Now()
	a := w.show(t)
	if a.Action != w.last.Action || w.began.IsZero() {
		w.began = t
	}
	c, ok := w.sheet.Clips[a.Action]
	if !ok {
		return
	}
	i := c.index(t.Sub(w.began))
	if !force && w.last == a && w.lastFrame == i {
		return
	}
	if w.sheet.load(a.Action) != nil {
		return
	}
	if w.surface.paint(w.handle, &w.sheet, i, a, w.scale, w.Chinese) {
		w.last = a
		w.lastFrame = i
	}
}
func (w *appWindow) workArea(primary bool) rect {
	var mon uintptr
	if primary {
		mon, _, _ = user.NewProc("MonitorFromPoint").Call(0, 1)
	} else {
		mon, _, _ = user.NewProc("MonitorFromWindow").Call(w.handle, 2)
	}
	info := monitorInfo{}
	info.Size = uint32(unsafe.Sizeof(info))
	ok, _, _ := user.NewProc("GetMonitorInfoW").Call(mon, uintptr(unsafe.Pointer(&info)))
	if ok == 0 {
		return rect{0, 0, 1024, 720}
	}
	return info.Work
}
func (w *appWindow) clamp(reset bool) {
	a := w.workArea(reset)
	x, y := w.Prefs.X, w.Prefs.Y
	if reset {
		x = a.Right - int32(w.surface.width) - 22
		y = a.Bottom - int32(w.surface.height) - 26
	}
	x = max(a.Left, min(x, a.Right-int32(w.surface.width)))
	y = max(a.Top, min(y, a.Bottom-int32(w.surface.height)))
	w.Prefs.X = x
	w.Prefs.Y = y
	w.Prefs.Placed = true
	reposition.Call(w.handle, 0, uintptr(x), uintptr(y), 0, 0, 0x15)
}
func (w *appWindow) apply(reset bool) {
	if !w.trayOK {
		w.Prefs.Hidden = false
		w.Prefs.Pass = false
	}
	style := uintptr(layerStyle)
	if w.Prefs.Pass {
		style |= 0x20
	}
	user.NewProc("SetWindowLongPtrW").Call(w.handle, ^uintptr(19), style)
	top := ^uintptr(0)
	if w.Prefs.Unpinned {
		top = ^uintptr(1)
	}
	reposition.Call(w.handle, top, 0, 0, 0, 0, 0x33)
	scale := 1.0
	dpi := user.NewProc("GetDpiForWindow")
	if dpi.Find() == nil {
		d, _, _ := dpi.Call(w.handle)
		if d >= 96 && d <= 384 {
			scale = float64(d) / 96
		}
	}
	w.scale = scale
	w.Prefs.Size = min(len(sizes)-1, max(0, w.Prefs.Size))
	side := int(math.Round(float64(sizes[w.Prefs.Size]) * scale))
	extra := 29.0
	if !w.Prefs.NoLoad {
		extra += 26
	}
	padding := int(math.Ceil(extra * scale))
	if (w.surface.side != side || w.surface.height != side+padding) && !w.surface.create(side, padding) {
		return
	}
	w.clamp(reset || !w.Prefs.Placed)
	if w.Prefs.Hidden {
		showWindow.Call(w.handle, 0)
	} else {
		w.paint(true)
		showWindow.Call(w.handle, 4)
	}
	w.save()
}
func (w *appWindow) restore() {
	w.Prefs.Hidden = false
	w.Prefs.Pass = false
	w.apply(false)
}

func proc(hwnd uintptr, msg uint32, a, b uintptr) uintptr {
	w := &app
	if w.handle == 0 {
		r, _, _ := defWindow.Call(hwnd, uintptr(msg), a, b)
		return r
	}
	switch msg {
	case 0x201: // left down
		user.NewProc("SetCapture").Call(hwnd)
		readCursor.Call(uintptr(unsafe.Pointer(&w.cursor)))
		var r rect
		readRect.Call(hwnd, uintptr(unsafe.Pointer(&r)))
		w.down = time.Now()
		w.origin = point{r.Left, r.Top}
		w.moving = false
	case 0x200:
		if !w.down.IsZero() && a&1 != 0 {
			var p point
			readCursor.Call(uintptr(unsafe.Pointer(&p)))
			dx, dy := p.X-w.cursor.X, p.Y-w.cursor.Y
			if !w.moving && dx*dx+dy*dy < 16 {
				return 0
			}
			w.moving = true
			reposition.Call(hwnd, 0, uintptr(w.origin.X+dx), uintptr(w.origin.Y+dy), 0, 0, 0x15)
		}
	case 0x202:
		if w.down.IsZero() {
			return 0
		}
		held := time.Since(w.down)
		w.down = time.Time{}
		user.NewProc("ReleaseCapture").Call()
		if w.moving {
			var r rect
			readRect.Call(hwnd, uintptr(unsafe.Pointer(&r)))
			w.Prefs.X = r.Left
			w.Prefs.Y = r.Top
			w.apply(false)
		} else {
			prev := w.Prefs
			w.touch(held, time.Now())
			if w.Prefs != prev {
				w.save()
			}
			w.began = time.Now()
			w.paint(true)
		}
	case 0x215:
		w.down = time.Time{} // capture lost
	case 0x205:
		w.popup()
	case 0x113:
		w.paint(false)
	case 0x7e, 0x2e0: // display layout / monitor DPI
		if w.down.IsZero() {
			w.apply(false)
		}
	case receivedEvent:
		w.sync()
	case restoreEvent:
		w.restore()
	case trayEvent:
		switch uint32(b) & 0xffff {
		case 0x202:
			w.restore()
		case 0x205, 0x405:
			w.popup()
		}
	case 0x10:
		user.NewProc("DestroyWindow").Call(hwnd)
	case 2:
		w.tray(2, false)
		w.surface.release()
		user.NewProc("PostQuitMessage").Call(0)
	default:
		if uintptr(msg) == taskbarRestart && taskbarRestart != 0 {
			w.trayOK = w.tray(0, false)
			if !w.trayOK {
				w.restore()
			}
			return 0
		}
		r, _, _ := defWindow.Call(hwnd, uintptr(msg), a, b)
		return r
	}
	return 0
}
func main() {
	runtime.LockOSThread()
	base, err := os.UserCacheDir()
	if err != nil {
		return
	}
	root := filepath.Join(base, "XiaoYun")
	lang, _, _ := kernel.NewProc("GetUserDefaultUILanguage").Call()
	app.root = root
	app.Chinese = lang&0x3ff == 4
	className := utf("XiaoYun.Desktop.Window")
	mutex, e := windows.CreateMutex(nil, false, utf("Local\\XiaoYun.Desktop.4"))
	if e == windows.ERROR_ALREADY_EXISTS {
		h, _, _ := user.NewProc("FindWindowW").Call(uintptr(unsafe.Pointer(className)), 0)
		if h != 0 {
			post.Call(h, restoreEvent, 0, 0)
		}
		return
	}
	if e != nil {
		return
	}
	defer windows.CloseHandle(mutex)
	app.Prefs.Size = 1
	if raw, err := os.ReadFile(filepath.Join(root, "display.json")); err == nil {
		var p preferences
		if json.Unmarshal(raw, &p) == nil {
			app.Prefs = p
		}
	}
	app.Prefs.Wins = min(2147483647, max(0, app.Prefs.Wins))
	app.Prefs.Read = min(app.Prefs.Wins, max(0, app.Prefs.Read))
	app.Current = sample{State: "unknown", Wins: app.Prefs.Wins}
	app.bridge.snapshot = app.Current
	app.bridge.phone = app.Prefs.LinkPhone
	app.bridge.noLoad = app.Prefs.NoLoad
	if app.sheet.init() != nil {
		return
	}
	instance, _, _ := kernel.NewProc("GetModuleHandleW").Call(0)
	icon, _, _ := user.NewProc("LoadIconW").Call(instance, 2)
	if icon == 0 {
		icon, _, _ = user.NewProc("LoadIconW").Call(0, 32512)
	}
	app.icon = icon
	cursor, _, _ := user.NewProc("LoadCursorW").Call(0, 32649)
	wc := windowClass{Proc: windows.NewCallback(proc), Instance: instance, Icon: icon, SmallIcon: icon, Cursor: cursor, Name: className}
	wc.Size = uint32(unsafe.Sizeof(wc))
	ok, _, _ := user.NewProc("RegisterClassExW").Call(uintptr(unsafe.Pointer(&wc)))
	if ok == 0 {
		return
	}
	x, y := int32(0), int32(0)
	if app.Prefs.Placed {
		x = app.Prefs.X
		y = app.Prefs.Y
	}
	hwnd, _, _ := user.NewProc("CreateWindowExW").Call(layerStyle, uintptr(unsafe.Pointer(className)), uintptr(unsafe.Pointer(utf("小云 · XiaoYun"))), 0x80000000, uintptr(x), uintptr(y), 172, 201, 0, 0, instance, 0)
	if hwnd == 0 {
		return
	}
	app.handle = hwnd
	taskbarRestart, _, _ = user.NewProc("RegisterWindowMessageW").Call(uintptr(unsafe.Pointer(utf("TaskbarCreated"))))
	app.trayOK = app.tray(0, false)
	app.apply(false)
	user.NewProc("SetTimer").Call(hwnd, 1, 50, 0)
	home := os.Getenv("CODEX_HOME")
	if home == "" {
		if path, e := os.UserHomeDir(); e == nil {
			home = filepath.Join(path, ".codex")
		}
	}
	quit := make(chan struct{})
	done := make(chan struct{})
	wake := func() { post.Call(hwnd, receivedEvent, 0, 0) }
	go app.bridge.monitor(home, app.Prefs.Wins, quit, wake)
	go app.bridge.transmit(root, quit, done, wake)
	var m message
	for {
		r, _, _ := getMessage.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			break
		}
		translateMessage.Call(uintptr(unsafe.Pointer(&m)))
		dispatchMessage.Call(uintptr(unsafe.Pointer(&m)))
	}
	close(quit)
	select {
	case <-done:
	case <-time.After(5 * time.Second):
	}
}
