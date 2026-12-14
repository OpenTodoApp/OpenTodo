package push

import (
	"context"
	"fmt"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	"github.com/OpenTodoApp/opentodo/internal/store"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
)

// Missed occurrences (OpenSpec change missed-occurrence-reminders): a relative
// reminder of an open repeating task fires again on each later occurrence day
// the series passes without being completed or skipped, at the same offset.
// Nothing is stored; the firing time is derived like web/src/lib/repeatReminder.ts.

// repeatLookback bounds the scan: a reminder whose stored firing is older than
// this no longer repeats (a yearly rule still reaches its next day).
const repeatLookback = 400 * 24 * time.Hour

// repeatQuery selects the reminders that fired before (delivered or dismissed
// for their stored firing, so dueQuery skips them) and may fire again: a
// relative reminder stored within repeatLookback on a task that has a repeat
// rule in some scope (missed-occurrence-reminders), or any reminder with an
// interval (repeating-reminders). The task, the rule and the kind's guards are
// read in Go.
const repeatQuery = `
SELECT f.scope_id, f.entity_id, CAST(f.value AS REAL), COALESCE(json_extract(tid.value, '$'), ''),
  COALESCE((SELECT CAST(x.value AS REAL) FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id AND x.field = 'offset_minutes' AND x.value <> 'null'), -1e18),
  COALESCE((SELECT CAST(x.value AS REAL) FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id AND x.field = 'delivered_at' AND x.value <> 'null'), 0),
  COALESCE((SELECT CAST(x.value AS REAL) FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id AND x.field = 'dismissed_at' AND x.value <> 'null'), 0),
  COALESCE((SELECT json_extract(x.value, '$') FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id AND x.field = 'kind'), 'relative'),
  COALESCE((SELECT CAST(x.value AS REAL) FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id AND x.field = 'repeat_minutes' AND x.value <> 'null'), 0)
FROM scope_fields f
JOIN scope_fields tid ON tid.scope_id = f.scope_id AND tid.entity = 'reminder' AND tid.entity_id = f.entity_id AND tid.field = 'task_id'
WHERE f.entity = 'reminder' AND f.field = 'fire_at' AND f.scope_id LIKE 'user:%' AND f.value <> 'null'
  AND CAST(f.value AS REAL) <= ?
  AND NOT EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id
      AND x.field = 'deleted_at' AND x.value <> 'null')
  AND EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id
      AND x.field IN ('delivered_at', 'dismissed_at') AND x.value <> 'null' AND CAST(x.value AS REAL) >= CAST(f.value AS REAL))
  AND ((CAST(f.value AS REAL) >= ?
      AND NOT EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id
        AND x.field = 'kind' AND x.value <> '"relative"')
      AND EXISTS (SELECT 1 FROM scope_fields r WHERE r.entity = 'task' AND r.entity_id = json_extract(tid.value, '$')
        AND r.field = 'recurrence' AND r.value NOT IN ('null', '""')))
    OR EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id
      AND x.field = 'repeat_minutes' AND x.value <> 'null'))
ORDER BY f.scope_id, f.entity_id`

// repeatCandidate is one reminder repeatQuery found.
type repeatCandidate struct {
	dueReminder
	offset               int64 // minutes; NoOffset when unset
	delivered, dismissed int64
	kind                 string
	every                int64 // repeat_minutes; 0 when unset
}

const noOffset = -1 << 59

// repeatCandidates runs repeatQuery for reminders stored as firing by nowMs.
func (s *Service) repeatCandidates(ctx context.Context, nowMs int64) ([]repeatCandidate, error) {
	out, err := store.AppendRows(ctx, s.db, nil, func(row store.Scanner) (c repeatCandidate, err error) {
		var scope string
		var fire, off, del, dis, every float64
		err = row.Scan(&scope, &c.ID, &fire, &c.TaskID, &off, &del, &dis, &c.kind, &every)
		c.UserID = scope[len("user:"):]
		c.FireAt, c.delivered, c.dismissed, c.every = int64(fire), int64(del), int64(dis), int64(every)
		c.offset = noOffset
		if off > -1e17 {
			c.offset = int64(off)
		}
		return c, err
	}, repeatQuery, nowMs, nowMs-repeatLookback.Milliseconds())
	if err != nil {
		return nil, fmt.Errorf("scan repeating reminders: %w", err)
	}
	return out, nil
}

// RepeatFireAt is the firing time of a relative reminder (offset in minutes,
// stored firing fireAt) for the latest occurrence day of its open task t after
// t's due, when that is later than fireAt and not after now; ok=false otherwise.
// Floating dues are read in loc. The twin of web repeatFireAt.
func RepeatFireAt(t opsync.Entity, offset, fireAt, nowMs int64, loc *time.Location) (int64, bool) {
	if t == nil || !opsync.IsNull(t["completed_at"]) || t.Deleted() || fireAt > nowMs {
		return 0, false
	}
	if sid := opsync.StringOf(t["series_id"]); sid != "" && opsync.IsRecordOf(sid, t) {
		return 0, false
	}
	rule, err := recurrence.Parse(opsync.StringOf(t["recurrence"]))
	due := zoned.DecodeDue(t["due"])
	if err != nil || rule.AfterCompletion() || due == nil {
		return 0, false
	}
	if loc == nil {
		loc = time.UTC
	}
	fireOn := func(date string) (int64, bool) {
		d := *due
		d.Date = date
		at, ok := zoned.DueInstantMs(&d, loc)
		return at + offset*60_000, ok
	}
	target := time.UnixMilli(nowMs - offset*60_000).In(loc).Format("2006-01-02")
	date, ok := rule.Latest(due.Date, target)
	if ok {
		if at, fine := fireOn(date); !fine || at > nowMs {
			date, ok = rule.Latest(due.Date, recurrence.AddDays(date, -1))
		}
	}
	if !ok {
		return 0, false
	}
	at, fine := fireOn(date)
	if !fine || at <= fireAt {
		return 0, false
	}
	return at, true
}

// dueRepeats lists the repeating reminders that fire now and were neither
// delivered nor dismissed for that firing; FireAt is the repeat's firing time.
func (s *Service) dueRepeats(ctx context.Context, nowMs int64, quiet map[string]bool) ([]dueReminder, error) {
	cands, err := s.repeatCandidates(ctx, nowMs)
	if err != nil || len(cands) == 0 {
		return nil, err
	}
	var out []dueReminder
	for _, c := range cands {
		t, err := s.sync.Get(ctx, c.UserID, "task", c.TaskID)
		if err != nil {
			return nil, err
		}
		var loc *time.Location
		if s.zone != nil {
			loc = s.zone(ctx, c.UserID)
		}
		at, ok := c.firing(t, nowMs, loc)
		if !ok || c.delivered >= at || c.dismissed >= at {
			continue
		}
		d := c.dueReminder
		d.FireAt = at
		fires, _, err := s.eligible(ctx, &d, quiet)
		if err != nil {
			return nil, err
		}
		if fires {
			out = append(out, d)
		}
	}
	return out, nil
}

// nextRepeatAt is the next firing time after nowMs of a repeating reminder that
// is not yet delivered or dismissed for it, or ok=false (looks at most three
// occurrence days ahead, the scheduler asks again after each pass).
func nextRepeatAt(t opsync.Entity, c repeatCandidate, nowMs int64, loc *time.Location) (int64, bool) {
	if t == nil || !opsync.IsNull(t["completed_at"]) || t.Deleted() {
		return 0, false
	}
	if sid := opsync.StringOf(t["series_id"]); sid != "" && opsync.IsRecordOf(sid, t) {
		return 0, false
	}
	rule, err := recurrence.Parse(opsync.StringOf(t["recurrence"]))
	due := zoned.DecodeDue(t["due"])
	if err != nil || rule.AfterCompletion() || due == nil {
		return 0, false
	}
	if loc == nil {
		loc = time.UTC
	}
	seen := max(c.FireAt, c.delivered, c.dismissed)
	date := due.Date
	if d, ok := rule.Latest(due.Date, time.UnixMilli(nowMs-c.offset*60_000).In(loc).Format("2006-01-02")); ok {
		date = d
	}
	for range 3 {
		if date != due.Date {
			if u := rule.Until(); u != "" && date > u {
				return 0, false
			}
			d := *due
			d.Date = date
			if at, ok := zoned.DueInstantMs(&d, loc); ok {
				if at += c.offset * 60_000; at > nowMs && at > seen {
					return at, true
				}
			}
		}
		next, err := rule.Next(date, date)
		if err != nil {
			return 0, false
		}
		date = next
	}
	return 0, false
}

// nextRepeatDue is the earliest firing of a repeating reminder: one due now
// (a time not after nowMs) or the next one ahead, ok=false for none.
func (s *Service) nextRepeatDue(ctx context.Context, nowMs int64) (time.Time, bool, error) {
	cands, err := s.repeatCandidates(ctx, nowMs)
	if err != nil {
		return time.Time{}, false, err
	}
	var best int64
	found := false
	for _, c := range cands {
		t, err := s.sync.Get(ctx, c.UserID, "task", c.TaskID)
		if err != nil {
			return time.Time{}, false, err
		}
		var loc *time.Location
		if s.zone != nil {
			loc = s.zone(ctx, c.UserID)
		}
		at, ok := c.firing(t, nowMs, loc)
		if !ok || c.delivered >= at || c.dismissed >= at {
			at, ok = c.next(t, nowMs, loc)
		}
		if ok && (!found || at < best) {
			best, found = at, true
		}
	}
	return time.UnixMilli(best), found, nil
}

// occurrences reports whether c repeats on missed occurrence days: a relative
// reminder with an offset, stored within repeatLookback.
func (c repeatCandidate) occurrences(nowMs int64) bool {
	return c.kind == "relative" && c.offset != noOffset && c.FireAt >= nowMs-repeatLookback.Milliseconds()
}

// firing is the latest derived firing of c not after nowMs: the later of its
// missed-occurrence and its interval firing, ok=false for none.
func (c repeatCandidate) firing(t opsync.Entity, nowMs int64, loc *time.Location) (int64, bool) {
	var at int64
	found := false
	if c.occurrences(nowMs) {
		at, found = RepeatFireAt(t, c.offset, c.FireAt, nowMs, loc)
	}
	if iv, ok := IntervalFireAt(t, c.kind, c.every, c.FireAt, nowMs); ok && (!found || iv > at) {
		at, found = iv, true
	}
	return at, found
}

// next is the earliest derived firing of c after nowMs, ok=false for none.
func (c repeatCandidate) next(t opsync.Entity, nowMs int64, loc *time.Location) (int64, bool) {
	var at int64
	found := false
	if c.occurrences(nowMs) {
		at, found = nextRepeatAt(t, c, nowMs, loc)
	}
	if iv, ok := nextIntervalAt(t, c.kind, c.every, c.FireAt, nowMs); ok && (!found || iv < at) {
		at, found = iv, true
	}
	return at, found
}
