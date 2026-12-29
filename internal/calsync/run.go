package calsync

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"time"
)

// CycleError is a failed cycle with the reason stored on the connection.
type CycleError struct{ Reason string }

func (e *CycleError) Error() string { return "calendar sync failed: " + e.Reason }

// Cycle runs one sync of c now and records the outcome (also Sync now). A
// failed cycle keeps what it already did; the error is a *CycleError.
func (w *Worker) Cycle(ctx context.Context, c *Connection) (RunCounts, error) {
	release, err := w.gate.Enter(ctx, InFlight, c.ID)
	if err != nil {
		return RunCounts{}, err
	}
	defer release()
	// Reload: a cycle that waited may find the connection changed or gone.
	fresh, err := w.Store.ByID(ctx, c.ID)
	if err != nil {
		return RunCounts{}, err
	}
	c = fresh
	if !c.Enabled || c.StoppedReason != "" || (c.TargetURL == "" && !c.ReadOnly) {
		return RunCounts{}, &CycleError{Reason: firstOf(c.StoppedReason, "not_syncable")}
	}
	cctx, cancel := context.WithTimeout(ctx, CycleTimeout)
	defer cancel()
	if c.ReadOnly {
		return w.readOnlyCycle(ctx, cctx, c)
	}
	targets, err := w.Store.ProjectTargets(ctx, c.ID)
	if err != nil {
		return RunCounts{}, err
	}
	// One cycle per target calendar with a calendar per project
	// (calsync-project-calendars D2), the connection's own target first.
	var total RunCounts
	var own *cycle
	for _, url := range c.targetCalendars(targets) {
		r := &cycle{w: w, c: c, target: url, targetOf: c.targetFunc(targets)}
		if url != c.TargetURL {
			tc := *c
			if tc.SyncToken, tc.CTag, err = w.Store.TargetState(ctx, c.ID, url); err != nil {
				return total, err
			}
			r.c = &tc
		}
		err = w.prepareFor(cctx, r, url)
		if err == nil {
			err = r.run(cctx)
		}
		if err == nil {
			err = r.tr.commit(cctx)
		}
		total = total.plus(r.counts)
		if err != nil {
			r.counts = total
			return total, w.fail(ctx, r, err)
		}
		if url == c.TargetURL {
			own = r
		} else if err := w.Store.SaveTargetState(ctx, c.ID, url, r.syncToken, r.ver.key()); err != nil {
			return total, err
		}
	}
	if err := w.Store.Success(ctx, c.ID, own.syncToken, own.ver.key(), total); err != nil {
		return total, err
	}
	w.Logger().Debug("calendar sync: cycle", "connection", c.ID, "moved", total.Moved, "written", total.Written, "removed", total.Removed)
	return total, nil
}

// readOnlyCycle is the cycle of a connection that writes tasks into no
// calendar (calsync-read-only): it only refreshes the shown calendars. No task
// is read back or written, and its client refuses every request that would
// change the account.
func (w *Worker) readOnlyCycle(ctx, cctx context.Context, c *Connection) (RunCounts, error) {
	r := &cycle{w: w, c: c}
	tr, err := w.transport(cctx, c)
	if err == nil {
		r.tr = tr
		err = r.readCalendars(cctx)
	}
	if err == nil {
		err = r.tr.commit(cctx)
	}
	if err != nil {
		return r.counts, w.fail(ctx, r, err)
	}
	if err := w.Store.Success(ctx, c.ID, "", "", r.counts); err != nil {
		return r.counts, err
	}
	w.Logger().Debug("calendar sync: read-only cycle", "connection", c.ID)
	return r.counts, nil
}

// prepareFor readies r to sync the calendar url of its connection.
func (w *Worker) prepareFor(ctx context.Context, r *cycle, url string) error {
	if w.Tasks == nil {
		return errors.New("calendar sync: no task source")
	}
	tr, err := w.transport(ctx, r.c)
	if err != nil {
		return err
	}
	r.target = url
	if _, ok := tr.(davTransport); ok {
		r.target = dirURL(url)
	}
	r.tr = tr
	return nil
}

// fail records a failed cycle and returns its *CycleError.
func (w *Worker) fail(ctx context.Context, r *cycle, err error) error {
	reason := reasonOf(err)
	if errors.Is(err, context.DeadlineExceeded) {
		reason = ReasonTimeout
	}
	if reason == "internal_error" {
		w.Logger().Error("calendar sync: cycle", "connection", r.c.ID, "err", err)
	} else {
		w.Logger().Debug("calendar sync: cycle failed", "connection", r.c.ID, "reason", reason)
	}
	var until time.Time
	if e, ok := errors.AsType[*Error](err); ok {
		until = e.Until
	}
	if reason == ReasonUnauthorized {
		w.Forget(r.c.ID)
	}
	if rerr := w.Store.Failure(ctx, r.c, reason, until, r.counts); rerr != nil {
		w.Logger().Error("calendar sync: record failure", "err", rerr)
	}
	return &CycleError{Reason: reason}
}

func firstOf(a, b string) string {
	if a != "" {
		return a
	}
	return b
}

// DiscoverCalDAV runs discovery for a CalDAV account before it is stored (the
// create route): start is what the user typed.
func (w *Worker) DiscoverCalDAV(ctx context.Context, start, username, password string) (string, *Discovery, error) {
	base, err := StartURL(start)
	if err != nil {
		return "", nil, err
	}
	d, err := basicDAV(w, base, username, password).Discover(ctx, base)
	return base, d, err
}

func basicDAV(w *Worker, base, username, password string) *DAV {
	auth := "Basic " + base64.StdEncoding.EncodeToString([]byte(username+":"+password))
	return NewDAV(w.HTTP, base, func(h http.Header) { h.Set("Authorization", auth) }, w.Version, w.Now)
}

// DiscoverGoogle runs discovery for a Google account with a fresh access token.
func (w *Worker) DiscoverGoogle(ctx context.Context, access string) (*Discovery, error) {
	dav := NewDAV(w.HTTP, w.GoogleBase, func(h http.Header) { h.Set("Authorization", "Bearer "+access) }, w.Version, w.Now)
	return dav.Discover(ctx, w.GoogleBase)
}

// Rediscover runs discovery again for a stored connection (Sync now, a new
// password, a Google reconnect) and records what it found.
func (w *Worker) Rediscover(ctx context.Context, c *Connection) error {
	if c.Provider == ProviderMicrosoft {
		g, err := w.graphFor(ctx, c)
		if err != nil {
			return err
		}
		acct, err := g.Discover(ctx)
		if err != nil {
			return err
		}
		return w.Store.SaveDiscovery(ctx, c, &Discovery{Home: w.GraphBase, Calendars: acct.Calendars})
	}
	dav, err := w.Client(ctx, c)
	if err != nil {
		return err
	}
	start := c.ServerURL
	if c.Provider == ProviderGoogle {
		start = w.GoogleBase
	}
	d, err := dav.Discover(ctx, start)
	if err != nil {
		return err
	}
	return w.Store.SaveDiscovery(ctx, c, d)
}

// RememberToken caches a Google access token just obtained (the callback).
func (w *Worker) RememberToken(connID string, t Token) { w.tokens.put(connID, t) }

// UpdateConnection applies a patch. Making a connection read-only waits for a
// cycle or an event edit of it in progress (the same gate), so nothing that
// started with the old client writes to the account after the answer
// (calsync-read-only).
func (w *Worker) UpdateConnection(ctx context.Context, userID, id string, p Patch) (*Connection, error) {
	if p.ReadOnly != nil && *p.ReadOnly {
		release, err := w.gate.Enter(ctx, InFlight, id)
		if err != nil {
			return nil, err
		}
		defer release()
	}
	return w.Store.Update(ctx, userID, id, p)
}
