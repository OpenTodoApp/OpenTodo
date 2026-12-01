// Package poll is the pass shared by the subscription pollers (calendar
// feeds, issue connections): the items due now, handled with bounded
// concurrency. When a pass runs is the tenant's jobs' business (internal/jobs).
package poll

import (
	"context"
	"log/slog"
	"sync"
	"time"
)

// Base is the logger and clock a poller embeds. The zero value logs to
// slog.Default and reads the wall clock.
type Base struct {
	Log *slog.Logger
	now func() time.Time
}

// Logger is Log, or slog.Default when unset.
func (b *Base) Logger() *slog.Logger {
	if b.Log == nil {
		return slog.Default()
	}
	return b.Log
}

// SetClock replaces the clock (tests).
func (b *Base) SetClock(now func() time.Time) { b.now = now }

// Now reads the clock SetClock installed, or the wall clock.
func (b *Base) Now() time.Time {
	if b.now != nil {
		return b.now()
	}
	return time.Now()
}

// Pass handles up to 50 items due now, at most limit at a time, and waits for
// them; it does nothing while enabled reports off. A failed due query is
// logged as "<name>: due".
func Pass[T any](ctx context.Context, b *Base, name string, enabled func(context.Context) bool,
	due func(context.Context, int) ([]T, error), limit int, fn func(*T)) {
	if enabled != nil && !enabled(ctx) {
		return
	}
	items, err := due(ctx, 50)
	if err != nil {
		b.Logger().Error(name+": due", "err", err)
		return
	}
	Each(items, limit, fn)
}

// Each runs fn for every item, at most limit at a time, and waits for all.
func Each[T any](items []T, limit int, fn func(*T)) {
	sem := make(chan struct{}, limit)
	var wg sync.WaitGroup
	for i := range items {
		sem <- struct{}{}
		wg.Add(1)
		go func() {
			defer func() { <-sem; wg.Done() }()
			fn(&items[i])
		}()
	}
	wg.Wait()
}

// Gate bounds a worker's runs: at most limit at once, and one at a time per
// connection, so a run by hand waits for a scheduled one. The zero value is
// ready; the first Enter fixes the limit.
type Gate struct {
	mu    sync.Mutex
	sem   chan struct{}
	locks map[string]*sync.Mutex
}

// Enter waits for a free slot, then for id's lock, and returns the function that
// releases both. It gives up with ctx's error while it waits for the slot.
func (g *Gate) Enter(ctx context.Context, limit int, id string) (release func(), err error) {
	g.mu.Lock()
	if g.sem == nil {
		g.sem = make(chan struct{}, limit)
		g.locks = map[string]*sync.Mutex{}
	}
	sem, l := g.sem, g.locks[id]
	if l == nil {
		l = &sync.Mutex{}
		g.locks[id] = l
	}
	g.mu.Unlock()
	select {
	case sem <- struct{}{}:
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	l.Lock()
	return func() { l.Unlock(); <-sem }, nil
}
