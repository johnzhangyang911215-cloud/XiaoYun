package main

import (
	"bytes"
	"encoding/json"
	"math"
	"testing"
	"time"
)

func TestHostLoad(t *testing.T) {
	for _, tt := range []struct {
		ticks  cpuTime
		expect int
	}{
		{cpuTime{50, 70, 30}, 50}, {cpuTime{100, 100, 0}, 0}, {cpuTime{0, 10, 90}, 100}, {cpuTime{0, 0, 0}, -1}, {cpuTime{999, 23, 52}, -1},
	} {
		if got := percentOrDash(busy(cpuTime{}, tt.ticks)); got != tt.expect {
			t.Fatal(got)
		}
	}
	if busy(cpuTime{12, 50, 20}, cpuTime{1, 40, 40}) != nil {
		t.Fatal("rewind")
	}
	n := time.Now()
	h := hostSampler{}
	calls := 0
	read := func() (*cpuTime, *int) {
		calls++
		v := 74
		return &cpuTime{uint64(23 * calls), uint64(41 * calls), uint64(59 * calls)}, &v
	}
	for i, want := range []int{-1, -1, 77, 77, 77} {
		cpu, ram := h.read(n.Add(time.Duration(i)*time.Second), true, read)
		if percentOrDash(cpu) != want || percentOrDash(ram) != 74 {
			t.Fatal(i, cpu, ram)
		}
	}
	if calls != 3 {
		t.Fatal("sampled more than once per interval")
	}
	if cpu, _ := h.read(n.Add(3*time.Minute), true, read); cpu != nil {
		t.Fatal("wake-up")
	}
	if cpu, ram := h.read(n, false, read); cpu != nil || ram != nil || h.previous != nil {
		t.Fatal("opt out")
	}
	d := display{}
	bad, zero, full := 300, 0, 100
	d.update(sample{State: "approval", CPU: &full, RAM: &zero}, n)
	a := d.show(n)
	if !a.Load || a.CPU != 100 || a.RAM != 0 || a.Action != "approval" {
		t.Fatal(a)
	}
	d.Prefs.NoLoad = true
	if d.show(n).Load {
		t.Fatal("load switch")
	}
	s := sample{State: "interrupted", CPU: &full, RAM: &full, Count: 999, Seconds: 31536000, Wins: 2147483647, Board: "overtime", Door: "0123456789ab:3"}
	packet, err := encode(s, bytes.Repeat([]byte{0xff}, 32), 1800000000000)
	if err != nil || len(packet) > 255 {
		t.Fatal(err, len(packet))
	}
	var m map[string]interface{}
	if json.Unmarshal(packet, &m) != nil || m["cpu"] != float64(100) || m["ram"] != float64(100) {
		t.Fatal("measurements dropped")
	}
	s.CPU = &zero
	s.RAM = &bad
	packet, err = encode(s, nil, 1)
	if err != nil || !bytes.Contains(packet, []byte("\"cpu\":0")) || bytes.Contains(packet, []byte("ram")) {
		t.Fatal("missing/invalid load")
	}
}

func TestWidgetBlend(t *testing.T) {
	for _, size := range sizes {
		for _, scale := range []float64{1, 1.25, 1.5, 2, 3, 4} {
			width := int(float64(size) * scale)
			height := width + int(math.Ceil(55*scale))
			p := make([]byte, 4*width*height)
			top := float64(height) - 53*scale
			b := chip{top, top + 25.5*scale, float64(width) / 2, 51 * scale, math.Min(148*scale, float64(width)-2), 14 * scale, top + 12.5*scale, 60 * scale, top + 36*scale, scale}
			composite(p, width, height, b, appearance{Label: "Working", Dot: 0xffd249, Load: true, CPU: 100, RAM: 100})
			for i := 0; i < len(p); i += 4 {
				for j := 0; j < 3; j++ {
					if p[i+j] > p[i+3] {
						t.Fatal("not premultiplied")
					}
				}
			}
			for i, x := range []float64{-.23, .23} {
				k := 4 * (width*int(b.meterY+8*scale) + int(b.cx+x*b.w))
				if p[k] < 210 || p[k+3] < 220 || (i == 0 && p[k+2] >= p[k+1]) || (i == 1 && p[k+2] <= p[k+1]) {
					t.Fatal(size, scale, p[k:k+4])
				}
			}
		}
	}
}
