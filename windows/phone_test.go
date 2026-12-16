package main

import (
	"bytes"
	"encoding/json"
	"testing"
	"time"
)

func TestLink(t *testing.T) {
	key := bytes.Repeat([]byte{99}, 32)
	data, e := encode(sample{State: "running", Count: 999, Seconds: 31536000, Wins: 2147483647, Board: "overtime", Door: "aabbccddeeff:3"}, key, 1800000000000)
	if e != nil || len(data) > 255 {
		t.Fatal(e, len(data))
	}
	var fields map[string]any
	if json.Unmarshal(data, &fields) != nil || len(fields) != 8 || fields["stamp"] == nil || fields["pair"] == nil {
		t.Fatal("frame schema")
	}
	if _, e := encode(sample{State: "running", Board: "office", Door: "tag:9"}, nil, 100); e == nil {
		t.Fatal()
	}
	if _, e := encode(sample{State: "arbitrary"}, nil, 100); e == nil {
		t.Fatal()
	}
	enc, e := seal(key, data, nil, "send")
	if e != nil {
		t.Fatal(e)
	}
	plain, e := unseal(key, enc, nil, "send")
	if e != nil || !bytes.Equal(data, plain) {
		t.Fatal()
	}
	ack := []byte("100,289,2,overtime,aabbccddeeff")
	reply, e := seal(key, ack, enc[:12], "ack")
	if e != nil {
		t.Fatal(e)
	}
	got, e := unseal(key, reply, enc[:12], "ack")
	if e != nil || !bytes.Equal(got, ack) {
		t.Fatal()
	}
	if _, e = unseal(key, reply, enc[:12], "send"); e == nil {
		t.Fatal()
	}
	enc[0] ^= 1
	if _, e = unseal(key, reply, enc[:12], "ack"); e == nil {
		t.Fatal()
	}
	for _, bad := range []string{"100,289,1,other", "100,289,1,office,bad-id", "220,289,1", "100,oops,2", "100,289,2,office,0123456789ab,x"} {
		if _, e := gauge(bad, "USB"); e == nil {
			t.Fatal(bad)
		}
	}
	if !localIP("10.0.0.5") || !localIP("192.168.1.2") || localIP("127.0.0.1") || localIP("1.1.1.1") || localIP("::1") {
		t.Fatal()
	}
	line := "TEST123   device product:blueline model:Pixel_3 device:blueline transport_id:4\r\n"
	if choosePhone(line, "") != "TEST123" || choosePhone(line+line, "") != "" || choosePhone(line, "OTHER") != "" || choosePhone("10.0.0.2:5555 "+line, "") != "" {
		t.Fatal()
	}
	now := time.Unix(1780000000, 0)
	b := bell{}
	s := sample{State: "running", Board: "overtime"}
	b.prepare(&s, now)
	r, e := gauge(string(got), "Wi-Fi")
	if e != nil {
		t.Fatal(e)
	}
	b.receive(r, now)
	if b.pending() == "" || s.Door != "ready" {
		t.Fatal()
	}
	b.answer("000000000000", 3)
	b.prepare(&s, now)
	if s.Door != "aabbccddeeff:0" {
		t.Fatal()
	}
	b.answer(b.pending(), 2)
	b.prepare(&s, now)
	if s.Door != "aabbccddeeff:2" || b.pending() != "" {
		t.Fatal()
	}
	b.prepare(&s, now.Add(6*time.Second))
	if s.Door != "ready" {
		t.Fatal()
	}
	b.receive(r, now.Add(20*time.Second))
	if b.pending() != "" {
		t.Fatal("repeated ticket")
	}
	r.ticket = "aaaaaaaaaaaa"
	b.receive(r, now.Add(20*time.Second))
	if b.pending() == "" {
		t.Fatal()
	}
	s.Board = ""
	b.prepare(&s, now.Add(20*time.Second))
	if b.pending() != "" || s.Door != "" {
		t.Fatal()
	}
}
