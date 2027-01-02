//go:build ios

// Command lib is the C library the iCloud proof app links: the server of
// mobile/icloudproof/core behind a handful of functions that take and return
// JSON text. Every returned string is freed by the caller with OTFree.
package main

/*
#include <stdlib.h>
*/
import "C"

import (
	"context"
	"encoding/json"
	"errors"
	"sync"
	"unsafe"

	"github.com/OpenTodoApp/opentodo/mobile/icloudproof/core"
)

var (
	mu  sync.Mutex
	run *core.Core
)

// reply is {"ok": value} or {"error": "why"}.
func reply(v any, err error) *C.char {
	out := map[string]any{"ok": v}
	if err != nil {
		out = map[string]any{"error": err.Error()}
	}
	raw, err := json.Marshal(out)
	if err != nil {
		raw = []byte(`{"error":"reply not encodable"}`)
	}
	return C.CString(string(raw))
}

// wire is a record as it crosses to Swift: the fields are bytes there, so a
// number is never read and written again in another form.
type wire struct {
	Name   string `json:"name"`
	Cells  []byte `json:"cells"`
	System []byte `json:"system,omitempty"`
}

func (w wire) record() (core.Record, error) {
	r := core.Record{Name: w.Name, System: w.System}
	return r, json.Unmarshal(w.Cells, &r.Cells)
}

func with(f func(context.Context, *core.Core) (any, error)) *C.char {
	mu.Lock()
	c := run
	mu.Unlock()
	if c == nil {
		return reply(nil, errors.New("not started"))
	}
	return reply(f(context.Background(), c))
}

// OTStart opens the data and starts the server; it answers the session cookie's value.
//
//export OTStart
func OTStart(dir *C.char, port C.int, version *C.char) *C.char {
	mu.Lock()
	defer mu.Unlock()
	if run == nil {
		c, err := core.Start(context.Background(), C.GoString(dir), int(port), C.GoString(version))
		if err != nil {
			return reply(nil, err)
		}
		run = c
	}
	return reply(run.Secret(), nil)
}

// OTListen makes sure the server answers after the app was suspended.
//
//export OTListen
func OTListen() *C.char {
	return with(func(_ context.Context, c *core.Core) (any, error) { return true, c.Listen() })
}

// OTChanged answers the names of the records to send.
//
//export OTChanged
func OTChanged() *C.char {
	return with(func(ctx context.Context, c *core.Core) (any, error) {
		names, err := c.Changed(ctx)
		if names == nil {
			names = []string{}
		}
		return names, err
	})
}

// OTOutgoing answers one record to send.
//
//export OTOutgoing
func OTOutgoing(name *C.char) *C.char {
	n := C.GoString(name)
	return with(func(ctx context.Context, c *core.Core) (any, error) {
		r, err := c.Outgoing(ctx, n)
		if err != nil {
			return nil, err
		}
		cells, err := json.Marshal(r.Cells)
		return wire{Name: r.Name, Cells: cells, System: r.System}, err
	})
}

// OTSent records a record iCloud accepted.
//
//export OTSent
func OTSent(record *C.char) *C.char {
	raw := C.GoString(record)
	return with(func(ctx context.Context, c *core.Core) (any, error) {
		var w wire
		if err := json.Unmarshal([]byte(raw), &w); err != nil {
			return nil, err
		}
		r, err := w.record()
		if err != nil {
			return nil, err
		}
		return true, c.Sent(ctx, r)
	})
}

// OTMerge takes a list of records from iCloud.
//
//export OTMerge
func OTMerge(records *C.char) *C.char {
	raw := C.GoString(records)
	return with(func(ctx context.Context, c *core.Core) (any, error) {
		var ws []wire
		if err := json.Unmarshal([]byte(raw), &ws); err != nil {
			return nil, err
		}
		records := make([]core.Record, len(ws))
		for i, w := range ws {
			var err error
			if records[i], err = w.record(); err != nil {
				return nil, err
			}
		}
		return true, c.Merge(ctx, records)
	})
}

// OTForget makes one record, or all with an empty name, go out again as new.
//
//export OTForget
func OTForget(name *C.char) *C.char {
	n := C.GoString(name)
	return with(func(ctx context.Context, c *core.Core) (any, error) {
		if n == "" {
			return true, c.Forget(ctx)
		}
		return true, c.ForgetOne(ctx, n)
	})
}

// OTStatus answers the counts and the fingerprint of the data.
//
//export OTStatus
func OTStatus() *C.char {
	return with(func(ctx context.Context, c *core.Core) (any, error) { return c.Status(ctx) })
}

// OTFree frees a string this library returned.
//
//export OTFree
func OTFree(s *C.char) { C.free(unsafe.Pointer(s)) }

func main() {}
