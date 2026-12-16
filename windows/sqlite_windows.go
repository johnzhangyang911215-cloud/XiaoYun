package main

import (
	"errors"
	"golang.org/x/sys/windows"
	"path/filepath"
	"unsafe"
)

// The Windows SDK SQLite implementation. Always use the System32 DLL.
var sqlite = windows.NewLazySystemDLL("winsqlite3.dll")
var openDB = sqlite.NewProc("sqlite3_open_v2")
var closeDB = sqlite.NewProc("sqlite3_close")
var busyDB = sqlite.NewProc("sqlite3_busy_timeout")
var prepareDB = sqlite.NewProc("sqlite3_prepare_v2")
var stepDB = sqlite.NewProc("sqlite3_step")
var countDB = sqlite.NewProc("sqlite3_column_count")
var textDB = sqlite.NewProc("sqlite3_column_text")
var sizeDB = sqlite.NewProc("sqlite3_column_bytes")
var doneDB = sqlite.NewProc("sqlite3_finalize")
var readError = errors.New("no compatible local state")

type windowsDB struct{ root string }

func (db windowsDB) rows(file, sql string) ([][]string, error) {
	if file != history && file != stateDB && file != logDB {
		return nil, readError
	}
	for _, p := range []*windows.LazyProc{openDB, closeDB, busyDB, prepareDB, stepDB, countDB, textDB, sizeDB, doneDB} {
		if p.Find() != nil {
			return nil, readError
		}
	}
	path, err := windows.BytePtrFromString(filepath.Join(db.root, file))
	if err != nil {
		return nil, readError
	}
	statement, err := windows.BytePtrFromString(sql)
	if err != nil {
		return nil, readError
	}
	var h, stmt uintptr
	rc, _, _ := openDB.Call(uintptr(unsafe.Pointer(path)), uintptr(unsafe.Pointer(&h)), 1, 0) // SQLITE_OPEN_READONLY
	if h != 0 {
		defer closeDB.Call(h)
	}
	if rc != 0 || h == 0 {
		return nil, readError
	}
	busyDB.Call(h, 140)
	rc, _, _ = prepareDB.Call(h, uintptr(unsafe.Pointer(statement)), uintptr(len(sql)), uintptr(unsafe.Pointer(&stmt)), 0)
	if rc != 0 || stmt == 0 {
		return nil, readError
	}
	defer doneDB.Call(stmt)
	columns, _, _ := countDB.Call(stmt)
	if columns == 0 || columns > 8 {
		return nil, readError
	}
	var result [][]string
	for {
		rc, _, _ = stepDB.Call(stmt)
		if rc == 101 {
			return result, nil
		}
		if rc != 100 || len(result) > 200000 {
			return nil, readError
		}
		row := make([]string, columns)
		for i := range row {
			address, _, _ := textDB.Call(stmt, uintptr(i))
			n, _, _ := sizeDB.Call(stmt, uintptr(i))
			if n > 256 {
				return nil, readError
			}
			if address != 0 && n > 0 {
				// SQLite owns this buffer until the next step. Make a Go copy immediately.
				buf := *(**byte)(unsafe.Pointer(&address))
				row[i] = string(unsafe.Slice(buf, int(n)))
			}
		}
		result = append(result, row)
	}
}
