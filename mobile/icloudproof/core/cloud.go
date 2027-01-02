package core

import (
	"context"
	"errors"
	"strconv"
	"sync"
)

// FakeCloud stands in for iCloud in tests: it refuses a save that was not based
// on the record's current version, as CloudKit does (serverRecordChanged).
type FakeCloud struct {
	mu   sync.Mutex
	recs map[string]Record
	log  []string // record names in the order they changed
	// Conflicts counts the refused saves.
	Conflicts int
}

// ErrChanged is a save refused because another device saved first.
var ErrChanged = errors.New("server record changed")

// NewFakeCloud returns an empty cloud.
func NewFakeCloud() *FakeCloud { return &FakeCloud{recs: map[string]Record{}} }

func (f *FakeCloud) saveRecord(r Record) (Record, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	cur, ok := f.recs[r.Name]
	if ok && string(cur.System) != string(r.System) {
		f.Conflicts++
		return cur, ErrChanged
	}
	f.log = append(f.log, r.Name)
	r.System = []byte(strconv.Itoa(len(f.log)))
	f.recs[r.Name] = r
	return r, nil
}

func (f *FakeCloud) since(pos int) ([]Record, int) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []Record
	seen := map[string]bool{}
	for _, n := range f.log[pos:] {
		if !seen[n] {
			seen[n] = true
			out = append(out, f.recs[n])
		}
	}
	return out, len(f.log)
}

// Exchange does what the app's Swift side does with CKSyncEngine: it sends what
// changed, merges a refused save and sends it again, then fetches the rest.
// skip leaves a save out, as a lost connection would; nil sends everything.
func (f *FakeCloud) Exchange(ctx context.Context, c *Core, pos int, skip func() bool) (int, error) {
	for range 5 {
		names, err := c.Changed(ctx)
		if err != nil {
			return pos, err
		}
		if len(names) == 0 {
			break
		}
		for _, n := range names {
			if skip != nil && skip() {
				continue
			}
			r, err := c.Outgoing(ctx, n)
			if err != nil {
				return pos, err
			}
			saved, err := f.saveRecord(*r)
			if errors.Is(err, ErrChanged) {
				err = c.Merge(ctx, []Record{saved})
			} else {
				err = c.Sent(ctx, saved)
			}
			if err != nil {
				return pos, err
			}
		}
	}
	recs, next := f.since(pos)
	if err := c.Merge(ctx, recs); err != nil {
		return pos, err
	}
	return next, nil
}
