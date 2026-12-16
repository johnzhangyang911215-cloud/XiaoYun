package main

import (
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestAtlas(t *testing.T) {
	var l library
	if e := l.init(); e != nil {
		t.Fatal(e)
	}
	frames := 0
	for name, c := range l.Clips {
		if e := l.load(name); e != nil {
			t.Fatal(name, e)
		}
		if c.index(time.Second*time.Duration(c.N)/time.Duration(c.FPS)+time.Millisecond) != c.Repeat {
			t.Fatal(name)
		}
		out := image.NewRGBA(image.Rect(0, 0, 172, 172))
		for i := 0; i < c.N; i++ {
			l.render(out, i)
			frames++
			if out.RGBAAt(0, 0).A > 3 || out.RGBAAt(171, 0).A > 3 {
				t.Fatal(name, i, "opaque corners")
			}
			count := 0
			for k := 3; k < len(out.Pix); k += 4 {
				if out.Pix[k] > 220 {
					count++
				}
				if out.Pix[k-3] > out.Pix[k] || out.Pix[k-2] > out.Pix[k] || out.Pix[k-1] > out.Pix[k] {
					t.Fatal("not premultiplied", name, i)
				}
			}
			if count < 1000 {
				t.Fatal("empty frame", name, i)
			}
		}
		if folder := os.Getenv("XIAOYUN_FRAMES_OUT"); folder != "" {
			l.render(out, 14)
			f, e := os.Create(filepath.Join(folder, name+".png"))
			if e != nil {
				t.Fatal(e)
			}
			if e = png.Encode(f, out); e != nil {
				t.Fatal(e)
			}
			f.Close()
		}
	}
	for _, x := range scenes {
		if _, ok := l.Clips[x.Name]; !ok {
			t.Fatal(x)
		}
	}
	t.Log(frames, "transparent frames checked")
}
func TestDisplay(t *testing.T) {
	n := time.Now()
	d := display{}
	d.update(sample{State: "idle"}, n)
	d.touch(time.Second, n)
	if d.show(n).Action != "nap" {
		t.Fatal()
	}
	d.touch(0, n)
	if d.show(n).Action != "pat" {
		t.Fatal()
	}
	for sec, want := range map[int]string{0: "working", 299: "working", 300: "coffee", 900: "study", 1800: "hurry", 3600: "overtime"} {
		d.update(sample{State: "running", Count: 3, Seconds: sec}, n)
		if d.show(n).Action != want {
			t.Fatal(sec)
		}
	}
	d.update(sample{State: "idle", Wins: 4}, n)
	if d.show(n).Action != "letter" {
		t.Fatal()
	}
	for i, x := range scenes {
		d.rehearse(i, n)
		if d.show(n).Action != x.Name {
			t.Fatal(i)
		}
		d.touch(0, n)
		if d.Prefs.Read != 0 {
			t.Fatal("demo signed real mail")
		}
	}
	d.rehearse(0, n)
	if d.show(n.Add(time.Second*13)).Action != "letter" {
		t.Fatal()
	}
	d.touch(0, n)
	if d.Prefs.Read != 4 || d.show(n).Action != "read" {
		t.Fatal()
	}
	d.update(sample{State: "running", Wins: 4}, n)
	d.rehearse(4, n)
	d.update(sample{State: "approval", Wins: 4, Board: "office"}, n)
	d.rehearse(1, n)
	if d.show(n).Action != "approval" {
		t.Fatal()
	}
	d.update(sample{State: "running", Board: "overtime"}, n)
	if d.show(n).Action != "remote" {
		t.Fatal()
	}
	d.update(sample{State: "unknown"}, n)
	if d.show(n).Label != "No data" {
		t.Fatal()
	}
}
