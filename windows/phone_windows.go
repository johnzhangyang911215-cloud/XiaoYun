package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/json"
	"golang.org/x/sys/windows"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

// Only the current Windows account can restore this locally created pairing.
func protect(data []byte, encrypt bool) ([]byte, error) {
	if len(data) == 0 || len(data) > 8192 {
		return nil, badFrame
	}
	input := windows.DataBlob{Size: uint32(len(data)), Data: &data[0]}
	var output windows.DataBlob
	var err error
	if encrypt {
		err = windows.CryptProtectData(&input, nil, nil, 0, nil, 1, &output)
	} else {
		err = windows.CryptUnprotectData(&input, nil, nil, 0, nil, 1, &output)
	}
	if err != nil {
		return nil, err
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(output.Data)))
	return append([]byte(nil), unsafe.Slice(output.Data, int(output.Size))...), nil
}

type pairing struct {
	Secret     []byte
	IP, Serial string
}
type phoneLink struct {
	pair               pairing
	root, serial, port string
	conn               net.Conn
	provision          bool
	next               time.Time
}

func (p *phoneLink) save() error {
	data, e := json.Marshal(p.pair)
	if e != nil {
		return e
	}
	b, e := protect(data, true)
	if e != nil {
		return e
	}
	return writeFile(p.root, "phone.bin", b)
}
func (p *phoneLink) start() error {
	if len(p.pair.Secret) == 32 {
		return nil
	}
	b, e := os.ReadFile(filepath.Join(p.root, "phone.bin"))
	if e == nil {
		raw, e := protect(b, false)
		if e != nil {
			return e
		}
		var info pairing
		if json.Unmarshal(raw, &info) != nil || len(info.Secret) != 32 || (info.Serial != "" && !serialID.MatchString(info.Serial)) {
			return badFrame
		}
		p.pair = info
		return nil
	}
	if !os.IsNotExist(e) {
		return e
	}
	key := make([]byte, 32)
	if _, e = rand.Read(key); e != nil {
		return e
	}
	p.pair.Secret = key
	if e = p.save(); e != nil {
		p.pair = pairing{}
		return e
	}
	return nil
}
func adb(args ...string) (string, error) {
	path, e := exec.LookPath("adb.exe")
	if e != nil {
		for _, sdk := range []string{os.Getenv("ANDROID_HOME"), os.Getenv("ANDROID_SDK_ROOT"), filepath.Join(os.Getenv("LOCALAPPDATA"), "Android", "Sdk")} {
			if !filepath.IsAbs(sdk) {
				continue
			}
			if name, err := exec.LookPath(filepath.Join(sdk, "platform-tools", "adb.exe")); err == nil {
				path = name
				break
			}
		}
	}
	if !filepath.IsAbs(path) {
		return "", badFrame
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2500*time.Millisecond)
	defer cancel()
	cmd := exec.CommandContext(ctx, path, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	out, e := cmd.Output()
	return strings.TrimSpace(string(out)), e
}
func (p *phoneLink) close() {
	if p.conn != nil {
		p.conn.Close()
		p.conn = nil
	}
	if p.port != "" {
		_, _ = adb("-s", p.serial, "forward", "--remove", "tcp:"+p.port)
		p.port = ""
	}
	p.next = time.Time{}
}
func (p *phoneLink) connect() {
	out, e := adb("devices", "-l")
	if e != nil {
		return
	}
	serial := choosePhone(out, p.pair.Serial)
	if serial == "" {
		return
	}
	port, e := adb("-s", serial, "forward", "tcp:0", "localabstract:cn.desk.codexlight.v1")
	if e != nil || number(port) < 1 || number(port) > 65535 {
		return
	}
	p.port = port
	p.serial = serial
	p.conn, e = net.DialTimeout("tcp4", net.JoinHostPort("127.0.0.1", port), 750*time.Millisecond)
	if e != nil {
		p.close()
		return
	}
	p.provision = true
}
func (p *phoneLink) cable(s sample) (receipt, error) {
	var key []byte
	if p.provision {
		key = p.pair.Secret
	}
	data, e := encode(s, key, time.Now().UnixMilli())
	if e != nil {
		return receipt{}, e
	}
	_ = p.conn.SetDeadline(time.Now().Add(920 * time.Millisecond))
	if _, e = p.conn.Write(append(data, '\n')); e != nil {
		return receipt{}, e
	}
	line, e := bufio.NewReader(io.LimitReader(p.conn, 513)).ReadString('\n')
	parts := strings.Fields(line)
	if e != nil || len(parts) != 4 || parts[0] != "OK" {
		return receipt{}, badFrame
	}
	r, e := gauge(parts[2], "USB")
	if e != nil {
		return receipt{}, e
	}
	p.provision = false
	if (parts[1] != p.pair.IP && localIP(parts[1])) || p.serial != p.pair.Serial {
		if localIP(parts[1]) {
			p.pair.IP = parts[1]
		}
		p.pair.Serial = p.serial
		if e = p.save(); e != nil {
			return receipt{}, e
		}
	}
	if parts[3] != "1" {
		return receipt{via: "USB · background"}, nil
	}
	return r, nil
}
func (p *phoneLink) publish(s sample) receipt {
	if p.start() != nil {
		return receipt{}
	}
	if p.conn == nil && !time.Now().Before(p.next) {
		p.connect()
		p.next = time.Now().Add(6 * time.Second)
	}
	if p.conn != nil {
		if r, e := p.cable(s); e == nil {
			return r
		}
		p.close()
		p.next = time.Now().Add(4 * time.Second)
	}
	r, _ := wireless(p.pair.IP, p.pair.Secret, s)
	return r
}
