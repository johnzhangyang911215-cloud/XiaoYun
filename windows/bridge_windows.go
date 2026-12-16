package main

import (
	"os"
	"path/filepath"
	"sync"
	"time"
)

func writeFile(root, name string, b []byte) error {
	if err := os.MkdirAll(root, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(root, "pending-")
	if err != nil {
		return err
	}
	tmp := f.Name()
	defer os.Remove(tmp)
	if _, err = f.Write(b); err != nil {
		f.Close()
		return err
	}
	if err = f.Close(); err != nil {
		return err
	}
	return os.Rename(tmp, filepath.Join(root, name))
}

type connection struct {
	sync.Mutex
	snapshot                    sample
	logOK, phone, noLoad        bool
	board, via, ticket, replyID string
	reply                       int
}

func (c *connection) monitor(home string, wins int, quit <-chan struct{}, wake func()) {
	m := monitor{db: windowsDB{home}, wins: wins}
	var load hostSampler
	tick := time.NewTicker(1150 * time.Millisecond)
	defer tick.Stop()
	for {
		s, ok := m.poll(time.Now(), 60)
		c.Lock()
		s.CPU, s.RAM = load.read(time.Now(), !c.noLoad, systemUsage)
		c.snapshot = s
		c.logOK = ok
		c.Unlock()
		wake()
		select {
		case <-quit:
			return
		case <-tick.C:
		}
	}
}
func (c *connection) transmit(root string, quit <-chan struct{}, done chan<- struct{}, wake func()) {
	p := phoneLink{root: root}
	b := bell{}
	defer close(done)
	defer p.close()
	tick := time.NewTicker(1150 * time.Millisecond)
	defer tick.Stop()
	for {
		select {
		case <-quit:
			return
		case <-tick.C:
		}
		c.Lock()
		on, s, board, id, reply := c.phone, c.snapshot, c.board, c.replyID, c.reply
		c.replyID = ""
		c.reply = 0
		c.Unlock()
		if !on {
			p.close()
			b = bell{}
			continue
		}
		s.Board = board
		b.prepare(&s, time.Now())
		if reply != 0 {
			b.answer(id, reply)
			b.prepare(&s, time.Now())
		}
		r := p.publish(s)
		b.receive(r, time.Now())
		c.Lock()
		if c.phone && c.board == board {
			c.via = r.via
			c.ticket = b.pending()
		}
		c.Unlock()
		wake()
	}
}
