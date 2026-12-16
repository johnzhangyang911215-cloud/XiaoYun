package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	xdraw "golang.org/x/image/draw"
	"golang.org/x/image/webp"
	"image"
	"image/draw"
	"time"
)

//go:embed frames/atlas.json frames/*.webp
var files embed.FS

type clip struct{ N, FPS, Repeat int }

func (c clip) index(delta time.Duration) int {
	i := int(max(0, delta) * time.Duration(c.FPS) / time.Second)
	if i < c.N {
		return i
	}
	return c.Repeat + (i-c.N)%(c.N-c.Repeat)
}

type library struct {
	Side, Cols int
	Clips      map[string]clip
	sheet      *image.RGBA
	name       string
}

func (l *library) init() error {
	data, e := files.ReadFile("frames/atlas.json")
	if e != nil {
		return e
	}
	if e = json.Unmarshal(data, l); e != nil {
		return e
	}
	if l.Side < 1 || l.Side > 1024 || l.Cols < 1 || l.Cols > 16 || len(l.Clips) < 1 {
		return errors.New("invalid atlas")
	}
	for _, c := range l.Clips {
		if c.FPS < 1 || c.FPS > 60 || c.N < 1 || c.N > 1000 || c.Repeat < 0 || c.Repeat >= c.N {
			return errors.New("invalid timing")
		}
	}
	return nil
}
func (l *library) load(name string) error {
	c, ok := l.Clips[name]
	if !ok {
		return errors.New("unknown animation")
	}
	if l.name == name {
		return nil
	}
	b, err := files.ReadFile("frames/" + name + ".webp")
	if err != nil {
		return err
	}
	pic, err := webp.Decode(bytes.NewReader(b))
	if err != nil {
		return err
	}
	if pic.Bounds().Dx() != l.Side*l.Cols || pic.Bounds().Dy() != l.Side*((c.N+l.Cols-1)/l.Cols) {
		return errors.New("wrong dimensions")
	}
	rgba := image.NewRGBA(pic.Bounds())
	draw.Draw(rgba, rgba.Bounds(), pic, image.Point{}, draw.Src)
	l.sheet = rgba
	l.name = name
	return nil
}

// RGBA is premultiplied, just like the Windows BLENDFUNCTION source. The final copy swaps R/B.
func (l *library) render(dst *image.RGBA, index int) {
	x, y := (index%l.Cols)*l.Side, (index/l.Cols)*l.Side
	src := image.Rect(x, y, x+l.Side, y+l.Side)
	xdraw.ApproxBiLinear.Scale(dst, dst.Bounds(), l.sheet, src, draw.Src, nil)
}
