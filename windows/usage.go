package main

import "time"

// Windows includes idle time in the kernel count. Use two snapshots so this is
// the fraction of CPU time busy over a recent interval, not since boot.
type cpuTime struct{ idle, kernel, user uint64 }

func busy(before, after cpuTime) *int {
	if before.idle > after.idle || before.kernel > after.kernel || before.user > after.user {
		return nil
	}
	total := after.kernel - before.kernel + (after.user - before.user)
	idle := after.idle - before.idle
	if total == 0 || total < idle {
		return nil
	}
	n := int(float64(total-idle)*100/float64(total) + .5)
	return &n
}

type hostSampler struct {
	previous *cpuTime
	last     time.Time
	cpu, ram *int
}

func (h *hostSampler) read(now time.Time, enabled bool, get func() (*cpuTime, *int)) (*int, *int) {
	if !enabled {
		*h = hostSampler{}
		return nil, nil
	}
	if !h.last.IsZero() {
		gap := now.Sub(h.last)
		if gap >= 0 && gap < 2*time.Second {
			return h.cpu, h.ram
		}
		if gap < 0 || gap > 10*time.Second {
			h.previous = nil
		}
	}
	cur, ram := get()
	h.cpu = nil
	if cur != nil && h.previous != nil {
		h.cpu = busy(*h.previous, *cur)
	}
	h.last, h.previous, h.ram = now, cur, ram
	return h.cpu, h.ram
}
func validPercent(n *int) bool { return n != nil && *n >= 0 && *n <= 100 }
func percentOrDash(n *int) int {
	if validPercent(n) {
		return *n
	}
	return -1
}
