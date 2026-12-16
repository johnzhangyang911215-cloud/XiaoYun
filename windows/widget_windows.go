package main

import (
	"golang.org/x/sys/windows"
	"image"
	"math"
	"runtime"
	"strconv"
	"unsafe"
)

var user = windows.NewLazySystemDLL("user32.dll")
var gdi = windows.NewLazySystemDLL("gdi32.dll")
var createDC = gdi.NewProc("CreateCompatibleDC")
var makeDIB = gdi.NewProc("CreateDIBSection")
var selectObject = gdi.NewProc("SelectObject")
var deleteDC = gdi.NewProc("DeleteDC")
var deleteObject = gdi.NewProc("DeleteObject")
var makeFont = gdi.NewProc("CreateFontW")
var bgMode = gdi.NewProc("SetBkMode")
var ink = gdi.NewProc("SetTextColor")
var measure = gdi.NewProc("GetTextExtentPoint32W")
var textOut = gdi.NewProc("TextOutW")
var flush = gdi.NewProc("GdiFlush")
var updateLayer = user.NewProc("UpdateLayeredWindow")

type point struct{ X, Y int32 }
type rect struct{ Left, Top, Right, Bottom int32 }
type bitmapHeader struct {
	Size                   uint32
	Width, Height          int32
	Planes, Bits           uint16
	Compression, ImageSize uint32
	Xpixels, Ypixels       int32
	Colors, Important      uint32
}
type surface struct {
	dc, bitmap, previous uintptr
	pixels               []byte
	width, height, side  int
	rgba                 *image.RGBA
}

func (s *surface) release() {
	if s.dc == 0 {
		return
	}
	selectObject.Call(s.dc, s.previous)
	deleteObject.Call(s.bitmap)
	deleteDC.Call(s.dc)
	*s = surface{}
}
func (s *surface) create(side, extra int) bool {
	s.release()
	s.side = side
	s.width = side
	s.height = side + extra
	s.dc, _, _ = createDC.Call(0)
	if s.dc == 0 {
		return false
	}
	h := bitmapHeader{Size: 40, Width: int32(s.width), Height: -int32(s.height), Planes: 1, Bits: 32}
	var addr *byte
	s.bitmap, _, _ = makeDIB.Call(s.dc, uintptr(unsafe.Pointer(&h)), 0, uintptr(unsafe.Pointer(&addr)), 0, 0)
	if s.bitmap == 0 || addr == nil {
		s.release()
		return false
	}
	s.previous, _, _ = selectObject.Call(s.dc, s.bitmap)
	s.pixels = unsafe.Slice(addr, s.width*s.height*4)
	s.rgba = image.NewRGBA(image.Rect(0, 0, side, side))
	bgMode.Call(s.dc, 1)
	ink.Call(s.dc, 0xffffff)
	return true
}

// Draw labels to the DIB as white-on-transparent masks. Keep GDI operations
// separate from the pixel pass, which produces premultiplied BGRA for DWM.
func (s *surface) text(label, family string, pixels, limit, cx, cy float64) float64 {
	if label == "" {
		return 0
	}
	fontName, _ := windows.UTF16PtrFromString(family)
	u, _ := windows.UTF16FromString(label)
	if len(u) < 2 {
		return 0
	}
	var ext point
	var prev, font uintptr
	for px := int(math.Round(pixels)); ; px-- {
		font, _, _ = makeFont.Call(uintptr(-px), 0, 0, 0, 600, 0, 0, 0, 1, 0, 0, 4, 0, uintptr(unsafe.Pointer(fontName)))
		if font == 0 {
			return 0
		}
		prev, _, _ = selectObject.Call(s.dc, font)
		measure.Call(s.dc, uintptr(unsafe.Pointer(&u[0])), uintptr(len(u)-1), uintptr(unsafe.Pointer(&ext)))
		if float64(ext.X) <= limit || px <= 8 {
			break
		}
		selectObject.Call(s.dc, prev)
		deleteObject.Call(font)
	}
	x, y := int(math.Round(cx-float64(ext.X)*.5)), int(math.Round(cy-float64(ext.Y)*.5))
	textOut.Call(s.dc, uintptr(x), uintptr(y), uintptr(unsafe.Pointer(&u[0])), uintptr(len(u)-1))
	flush.Call()
	selectObject.Call(s.dc, prev)
	deleteObject.Call(font)
	runtime.KeepAlive(u)
	return float64(ext.X)
}

func (s *surface) caption(a appearance, scale float64, cn bool) {
	if !a.Load && a.Label == "" {
		return
	}
	family := "Segoe UI"
	if cn {
		family = "Microsoft YaHei UI"
	}
	titlePx, meterPx, minW := 13.0, 12.0, 164.0
	if float64(s.width)/scale < 190 {
		minW, meterPx = 148, 11
	}
	if float64(s.width)/scale < 150 {
		titlePx, meterPx = 11, 10
	}
	cx := float64(s.width) / 2
	h := 25 * scale
	if a.Load {
		h += 26 * scale
	}
	if a.Label == "" {
		h = 32 * scale
	}
	top := float64(s.height) - h - 2*scale
	if a.Label == "" {
		top -= 17 * scale
	}
	cy := top + h*.5
	titleY := top + 12.5*scale
	titleW := s.text(a.Label, family, titlePx*scale, 2*cx-31*scale, cx+6.5*scale, titleY)
	w := titleW + 34*scale
	if a.Load {
		w = math.Max(w, minW*scale)
	}
	w = math.Min(float64(s.width)-2, w)
	left := cx - w/2
	r := math.Min(14*scale, h/2)
	meterY := top + h - 15*scale
	if a.Label == "" {
		meterY -= 1.5 * scale
	}
	values := [2]int{a.CPU, a.RAM}
	if a.Load {
		for i, name := range []string{"CPU", "RAM"} {
			val := "—"
			if values[i] >= 0 {
				val = strconv.Itoa(values[i]) + "%"
			}
			s.text(name+" "+val, "Segoe UI", meterPx*scale, .414*w, left+w*(.27+.46*float64(i)), meterY)
		}
	}
	composite(s.pixels, s.width, s.height, chip{top, cy, cx, h, w, r, titleY, titleW, meterY, scale}, a)
}
func (s *surface) paint(hwnd uintptr, l *library, i int, a appearance, scale float64, cn bool) bool {
	if s.dc == 0 {
		return false
	}
	l.render(s.rgba, i)
	clear(s.pixels)
	s.caption(a, scale, cn)
	for off := 0; off < len(s.rgba.Pix); off += 4 {
		p := s.rgba.Pix[off : off+4]
		s.pixels[off] = p[2]
		s.pixels[off+1] = p[1]
		s.pixels[off+2] = p[0]
		s.pixels[off+3] = p[3]
	}
	zero := point{}
	size := point{int32(s.width), int32(s.height)}
	blend := [4]byte{0, 0, 255, 1}
	ok, _, _ := updateLayer.Call(hwnd, 0, 0, uintptr(unsafe.Pointer(&size)), s.dc, uintptr(unsafe.Pointer(&zero)), 0, uintptr(unsafe.Pointer(&blend)), 2)
	return ok != 0
}
