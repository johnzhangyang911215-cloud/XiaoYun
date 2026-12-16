package main

import "math"

// Platform-independent composition keeps the same color math testable off Windows.
type chip struct{ top, cy, cx, h, w, r, titleY, titleW, meterY, scale float64 }

func composite(p []byte, width, height int, b chip, a appearance) {
	scale := b.scale
	for y := max(0, int(b.top)-1); y < min(height, int(b.top+b.h)+2); y++ {
		fy := float64(y) + .5
		dy := math.Max(0, math.Abs(fy-b.cy)-b.h/2+b.r)
		for x := 0; x < width; x++ {
			fx := float64(x) + .5
			dx := math.Max(0, math.Abs(fx-b.cx)-b.w/2+b.r)
			dist := math.Hypot(dx, dy) - b.r
			if dist >= .5 {
				continue
			}
			k := (y*width + x) * 4
			mask := float64(p[k]) / 255
			edge := math.Min(1, math.Max(0, dist+.5+scale))
			dot := 0.0
			if a.Label != "" {
				dot = math.Min(1, math.Max(0, 3.5*scale+.5-math.Hypot(fx-b.cx+b.titleW/2+6.5*scale, fy-b.titleY)))
			}
			value := uint32(0xffffff)
			track := 0.0
			if a.Load && fy >= b.meterY-9*scale {
				v, center := a.CPU, b.cx-.23*b.w
				value = 0x78d6ff
				if fx >= b.cx {
					v, center, value = a.RAM, b.cx+.23*b.w, 0xc4afff
				}
				start := center - b.w*.185
				position := (fx - start) / (.37 * b.w)
				if position >= 0 && position < 1 {
					bar := math.Min(1, math.Max(0, 1.25*scale+.5-math.Abs(fy-b.meterY-8*scale)))
					if position*100 < float64(v) {
						mask = math.Max(mask, bar)
					} else {
						track = bar
					}
				}
			}
			alpha := math.Min(1, .5-dist) * (.94 + .06*math.Max(mask, dot))
			for j, c := range [3]float64{37, 20, 19} {
				color := (c+edge*49+track*45)*(1-mask) + float64(byte(value>>(8*j)))*mask
				color = color*(1-dot) + dot*float64(byte(a.Dot>>(8*j)))
				p[k+j] = byte(math.Round(color * alpha))
			}
			p[k+3] = byte(math.Round(255 * alpha))
		}
	}
}
