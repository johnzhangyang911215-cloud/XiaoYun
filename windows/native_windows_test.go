//go:build windows && amd64

package main

import (
	"bytes"
	"golang.org/x/sys/windows"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"
	"unsafe"
)

// Only disposable data and an invisible window. No user's Codex installation,
// settings, active pairing, network or administrator privileges are needed.
func TestWin32HostAndDPAPI(t *testing.T) {
	if unsafe.Sizeof(memoryInfo{}) != 64 || unsafe.Sizeof(windowClass{}) != 80 || unsafe.Sizeof(trayData{}) != 976 || unsafe.Sizeof(bitmapHeader{}) != 40 {
		t.Fatal("Windows ABI layout")
	}
	old, ram := systemUsage()
	time.Sleep(300 * time.Millisecond)
	current, _ := systemUsage()
	if old == nil || current == nil || !validPercent(ram) || !validPercent(busy(*old, *current)) {
		t.Fatal("system counters")
	}
	sample := bytes.Repeat([]byte{9}, 32)
	data, err := protect(sample, true)
	if err != nil || bytes.Equal(sample, data) {
		t.Fatal("DPAPI encrypt", err)
	}
	restored, err := protect(data, false)
	if err != nil || !bytes.Equal(sample, restored) {
		t.Fatal("DPAPI round-trip", err)
	}
}

func TestWinSQLite(t *testing.T) {
	dir := t.TempDir()
	d := windowsDB{root: dir}
	name := filepath.Join(dir, history)
	if _, err := d.rows(history, "SELECT 1"); err == nil {
		t.Fatal("missing file unexpectedly opened")
	}
	if _, err := os.Stat(name); !os.IsNotExist(err) {
		t.Fatal("read-only query created a database")
	}
	// Seed a blank test file. SQLite can query literals without an existing schema.
	if err := os.WriteFile(name, nil, 0600); err != nil {
		t.Fatal(err)
	}
	rows, err := d.rows(history, "SELECT 12, '小云', NULL")
	if err != nil || len(rows) != 1 || len(rows[0]) != 3 || rows[0][0] != "12" || rows[0][1] != "小云" || rows[0][2] != "" {
		t.Fatal("winsqlite3", err, rows)
	}
	if _, err = d.rows(history, "CREATE TABLE must_fail(v INT)"); err == nil {
		t.Fatal("SQLite write unexpectedly succeeded")
	}
}

func TestNativeHiddenLayer(t *testing.T) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	class, _ := windows.UTF16PtrFromString("STATIC")
	window, _, e := user.NewProc("CreateWindowExW").Call(layerStyle, uintptr(unsafe.Pointer(class)), 0, 0x80000000, 0, 0, 172, 227, 0, 0, 0, 0)
	if window == 0 {
		t.Fatal("invisible test window", e)
	}
	defer user.NewProc("DestroyWindow").Call(window)
	var lib library
	if lib.init() != nil || lib.load("working") != nil {
		t.Fatal("missing sprites")
	}
	var s surface
	defer s.release()
	for _, n := range []int{124, 172, 228, 282} {
		if !s.create(n, 55) {
			t.Fatal("DIB", n)
		}
		for i, label := range []string{"进行中  01:23", "Working  01:23", ""} {
			a := appearance{Action: "working", Label: label, Dot: 0xffd249, Load: true, CPU: 24, RAM: 100}
			if !s.paint(window, &lib, 3, a, 1, i == 0) {
				t.Fatal("UpdateLayeredWindow", n, label)
			}
			if i != 2 {
				white := 0
				for k := n * n * 4; k < n*(n+25)*4; k += 4 {
					if s.pixels[k] > 175 && s.pixels[k+1] > 175 && s.pixels[k+2] > 175 {
						white++
					}
				}
				if white < 5 {
					t.Fatal("missing GDI text", label)
				}
			}
		}
	}
}
