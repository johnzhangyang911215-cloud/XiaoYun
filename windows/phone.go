package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/netip"
	"regexp"
	"strings"
	"time"
)

var badFrame = errors.New("invalid phone packet")
var serialID = regexp.MustCompile("^[a-zA-Z0-9_-]{1,96}$")
var ticketID = regexp.MustCompile("^[a-f0-9]{12}$")

func localIP(s string) bool {
	ip, e := netip.ParseAddr(s)
	return e == nil && ip.Is4() && ip.IsPrivate()
}
func choosePhone(list, remembered string) string {
	var target string
	for _, row := range strings.Split(list, "\n") {
		f := strings.Fields(row)
		if len(f) < 4 || f[1] != "device" || !serialID.MatchString(f[0]) ||
			!strings.Contains(" "+row+" ", " model:Pixel_3 ") || !strings.Contains(" "+row+" ", " device:blueline ") {
			continue
		}
		if remembered != "" && f[0] != remembered {
			continue
		}
		if target != "" {
			return ""
		}
		target = f[0]
	}
	return target
}

type phoneFrame struct {
	sample
	Stamp int64  `json:"stamp"`
	Pair  string `json:"pair,omitempty"`
}

func encode(s sample, pair []byte, stamp int64) ([]byte, error) {
	if !validPercent(s.CPU) {
		s.CPU = nil
	}
	if !validPercent(s.RAM) {
		s.RAM = nil
	}
	switch s.State {
	case "idle", "running", "approval", "done", "failed", "offline", "interrupted", "unknown":
	default:
		return nil, badFrame
	}
	if s.Board != "" && s.Board != "office" && s.Board != "overtime" {
		return nil, badFrame
	}
	if s.Board == "" {
		s.Door = ""
	}
	if s.Door != "" && s.Door != "ready" && (len(s.Door) != 14 || !ticketID.MatchString(s.Door[:12]) || s.Door[12] != ':' || s.Door[13] < '0' || s.Door[13] > '3') {
		return nil, badFrame
	}
	if len(pair) != 0 && len(pair) != 32 {
		return nil, badFrame
	}
	b, e := json.Marshal(phoneFrame{s, stamp, base64.StdEncoding.EncodeToString(pair)})
	if e != nil || len(b) > 255 {
		return nil, badFrame
	}
	return b, nil
}
func crypt(master []byte, context string) (cipher.AEAD, error) {
	if len(master) != 32 {
		return nil, badFrame
	}
	hash := sha256.Sum256(append([]byte("codexlight/"+context+"/v1"), master...))
	block, e := aes.NewCipher(hash[:])
	if e != nil {
		return nil, e
	}
	return cipher.NewGCM(block)
}
func seal(key, plain, aad []byte, context string) ([]byte, error) {
	a, e := crypt(key, context)
	if e != nil {
		return nil, e
	}
	nonce := make([]byte, 12)
	if _, e = io.ReadFull(rand.Reader, nonce); e != nil {
		return nil, e
	}
	return a.Seal(nonce, nonce, plain, aad), nil
}
func unseal(key, data, aad []byte, context string) ([]byte, error) {
	if len(data) < 28 || len(data) > 512 {
		return nil, badFrame
	}
	a, e := crypt(key, context)
	if e != nil {
		return nil, e
	}
	return a.Open(nil, data[:12], data[12:], aad)
}

type receipt struct{ via, sign, ticket string }

func gauge(s, mode string) (receipt, error) {
	parts := strings.Split(s, ",")
	if len(parts) < 3 || len(parts) > 5 {
		return receipt{}, badFrame
	}
	for i := 0; i < 3; i++ {
		if fmt.Sprint(number(parts[i])) != parts[i] {
			return receipt{}, badFrame
		}
	}
	if level := number(parts[0]); level < 0 || level > 100 {
		return receipt{}, badFrame
	}
	r := receipt{via: mode}
	if len(parts) >= 4 {
		if parts[3] != "office" && parts[3] != "overtime" {
			return receipt{}, badFrame
		}
		r.sign = parts[3]
	}
	if len(parts) == 5 {
		if !ticketID.MatchString(parts[4]) {
			return receipt{}, badFrame
		}
		r.ticket = parts[4]
	}
	return r, nil
}
func wireless(ip string, key []byte, s sample) (receipt, error) {
	if !localIP(ip) {
		return receipt{}, badFrame
	}
	conn, e := net.DialTimeout("udp4", net.JoinHostPort(ip, "49371"), time.Second)
	if e != nil {
		return receipt{}, e
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(650 * time.Millisecond))
	b, e := encode(s, nil, time.Now().UnixMilli())
	if e != nil {
		return receipt{}, e
	}
	sealed, e := seal(key, b, nil, "send")
	if e != nil {
		return receipt{}, e
	}
	if _, e = conn.Write(sealed); e != nil {
		return receipt{}, e
	}
	var buf [513]byte
	n, e := conn.Read(buf[:])
	if e != nil {
		return receipt{}, e
	}
	msg, e := unseal(key, buf[:n], sealed[:12], "ack")
	if e != nil {
		return receipt{}, e
	}
	return gauge(string(msg), "Wi-Fi")
}

type bell struct {
	sign, ticket, prior string
	last, created       time.Time
	reply               int
}

func (b *bell) clear() { b.ticket = ""; b.reply = 0 }
func (b *bell) prepare(s *sample, now time.Time) {
	if s.Board != b.sign || now.Sub(b.last) >= 6*time.Second || now.Sub(b.created) >= 90*time.Second {
		b.clear()
	}
	b.sign = s.Board
	s.Door = ""
	if s.Board == "" {
		return
	}
	s.Door = "ready"
	if b.ticket != "" {
		s.Door = fmt.Sprintf("%s:%d", b.ticket, b.reply)
	}
}
func (b *bell) receive(r receipt, now time.Time) {
	if r.sign == "" || r.sign != b.sign {
		return
	}
	if r.ticket == "" {
		b.clear()
		return
	}
	if b.ticket == r.ticket {
		b.last = now
		return
	}
	if b.ticket != "" || b.prior == r.ticket || now.Sub(b.created) < 15*time.Second {
		return
	}
	b.created = now
	b.last = now
	b.ticket = r.ticket
	b.prior = r.ticket
}
func (b *bell) answer(id string, n int) {
	if b.ticket == id && id != "" && b.reply == 0 && n >= 1 && n <= 3 {
		b.reply = n
	}
}
func (b *bell) pending() string {
	if b.reply == 0 {
		return b.ticket
	}
	return ""
}
