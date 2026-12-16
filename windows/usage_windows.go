package main

import "unsafe"

var systemTimes = kernel.NewProc("GetSystemTimes")
var memoryStatus = kernel.NewProc("GlobalMemoryStatusEx")

// Layout of MEMORYSTATUSEX on Win64. The second DWORD is dwMemoryLoad.
type memoryInfo struct {
	Size, Load                                                                            uint32
	TotalPhys, AvailPhys, TotalPage, AvailPage, TotalVirtual, AvailVirtual, AvailExtended uint64
}

func systemUsage() (*cpuTime, *int) {
	ticks := &cpuTime{}
	result, _, _ := systemTimes.Call(uintptr(unsafe.Pointer(&ticks.idle)), uintptr(unsafe.Pointer(&ticks.kernel)), uintptr(unsafe.Pointer(&ticks.user)))
	if result == 0 {
		ticks = nil
	}
	var info memoryInfo
	info.Size = uint32(unsafe.Sizeof(info))
	result, _, _ = memoryStatus.Call(uintptr(unsafe.Pointer(&info)))
	if result == 0 || info.TotalPhys == 0 || info.Load > 100 {
		return ticks, nil
	}
	load := int(info.Load)
	return ticks, &load
}
