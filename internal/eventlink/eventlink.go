// Package eventlink moves tasks with the calendar events they are linked to
// (OpenSpec change event-linked-tasks, design D3).
//
// A task links to an event through two op fields: event_link, the link id the
// server serves with each cached event (calfeed.LinkID), and event_at, the
// event's start as wall time when the task's dates were last aligned with it.
// When the server stores a calendar's events, Follower.Run shifts each linked
// task by as much as its event moved and records the new event_at, through the
// op log as a user who sees the task. A task whose event is not stored is left
// alone: a failed fetch, a smaller window or a deleted event moves nothing.
package eventlink

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/calfeed"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// chunk bounds the links matched in one task query.
const chunk = 500

// Follower moves linked tasks after a calendar's events are stored.
type Follower struct {
	Sync  *opsync.Service
	Feeds *calfeed.Store
	Now   func() time.Time
	Log   *slog.Logger
}

// Device is the op device of the moves for one calendar.
func Device(subscriptionID string) string { return opsync.EventDevicePrefix + subscriptionID }

// Run moves the tasks linked to the events of one calendar. Errors are
// logged: storing the calendar has already succeeded.
func (f *Follower) Run(ctx context.Context, subscriptionID string) {
	if err := f.run(ctx, subscriptionID); err != nil && f.Log != nil {
		f.Log.Error("event links: follow", "err", err)
	}
}

func (f *Follower) run(ctx context.Context, subID string) error {
	starts, err := f.Feeds.LinkStarts(ctx, subID)
	if err != nil || len(starts) == 0 {
		return err
	}
	users, err := f.Feeds.Audience(ctx, subID)
	if err != nil {
		return err
	}
	links := make([]json.RawMessage, 0, len(starts))
	for l := range starts {
		b, _ := json.Marshal(l)
		links = append(links, b)
	}
	done := map[string]bool{}
	now := time.Now
	if f.Now != nil {
		now = f.Now
	}
	for _, user := range users {
		for i := 0; i < len(links); i += chunk {
			tasks, err := f.Sync.ListWhere(ctx, user, "task", false, &opsync.Match{Field: "event_link", Values: links[i:min(i+chunk, len(links))]})
			if err != nil {
				return err
			}
			for _, t := range tasks {
				id := str(t["id"])
				if done[id] {
					continue
				}
				done[id] = true
				ev, ok := starts[str(t["event_link"])]
				if !ok {
					continue
				}
				ops := Ops(subID, t, At(ev), f.Sync.ServerTSAt(now().UnixMilli()))
				if len(ops) == 0 {
					continue
				}
				res, err := f.Sync.ApplyStrict(ctx, user, ops)
				if err != nil {
					if refused(err) {
						done[id] = false // another user may be allowed to
						continue
					}
					return err
				}
				if res.Applied > 0 {
					f.Sync.NotifyApplied(res, Device(subID))
				}
			}
		}
	}
	return nil
}

func refused(err error) bool {
	var rej *opsync.RejectedError
	return errors.As(err, &rej) || errors.Is(err, opsync.ErrForbidden)
}

// At is an event's start as event_at: "YYYY-MM-DD" for an all-day event,
// else "YYYY-MM-DDTHH:MM" in the event's own zone.
func At(ev calfeed.LinkedStart) string {
	if ev.AllDay || ev.Start.Time == nil {
		return ev.Start.Date
	}
	return ev.Start.Date + "T" + *ev.Start.Time
}

// due is a task's do-on date.
type due struct {
	Date string  `json:"date"`
	Time *string `json:"time,omitempty"`
	TZ   *string `json:"tz,omitempty"`
}

const (
	dateLayout = "2006-01-02"
	wallLayout = "2006-01-02T15:04"
)

func parseAt(s string) (time.Time, bool, bool) {
	if t, err := time.Parse(wallLayout, s); err == nil {
		return t, true, true
	}
	t, err := time.Parse(dateLayout, s)
	return t, false, err == nil
}

// Ops are the ops that move task t from its event_at to at, none when it
// need not or must not move: done, deleted, repeating, without a do-on date
// or event_at, or already aligned. Ids are derived from the new start, so a
// second run writes the same ops.
func Ops(subID string, t opsync.Entity, at string, ts int64) []opsync.Op {
	from := str(t["event_at"])
	if from == "" || from == at || set(t["completed_at"]) || set(t["deleted_at"]) || set(t["recurrence"]) {
		return nil
	}
	var d due
	if json.Unmarshal(t["due"], &d) != nil || d.Date == "" {
		return nil
	}
	oldT, oldTimed, ok1 := parseAt(from)
	newT, newTimed, ok2 := parseAt(at)
	dueDay, err := time.Parse(dateLayout, d.Date)
	if !ok1 || !ok2 || err != nil {
		return nil
	}
	moved := d
	if oldTimed && newTimed && d.Time != nil {
		wall, err := time.Parse(wallLayout, d.Date+"T"+*d.Time)
		if err != nil {
			return nil
		}
		wall = wall.Add(newT.Sub(oldT))
		clock := wall.Format("15:04")
		moved.Date, moved.Time = wall.Format(dateLayout), &clock
	} else {
		days := int(day(newT).Sub(day(oldT)).Hours() / 24)
		moved.Date = dueDay.AddDate(0, 0, days).Format(dateLayout)
	}
	shift := int(mustDay(moved.Date).Sub(dueDay).Hours() / 24)
	tid := str(t["id"])
	op := func(field string, v any) opsync.Op {
		b, _ := json.Marshal(v)
		return opsync.Op{ID: opID(subID, tid, field, at), Entity: "task", EntityID: tid, Field: field,
			Value: b, TS: ts, Device: Device(subID)}
	}
	var ops []opsync.Op
	if moved.Date != d.Date || (moved.Time != nil && d.Time != nil && *moved.Time != *d.Time) {
		ops = append(ops, op("due", moved))
	}
	if start := str(t["start"]); shift != 0 && start != "" && start != "someday" {
		if s, err := time.Parse(dateLayout, start); err == nil {
			ops = append(ops, op("start", s.AddDate(0, 0, shift).Format(dateLayout)))
		}
	}
	return append(ops, op("event_at", at))
}

// opID is the id of one move's op: the same move always has the same id.
func opID(subID, taskID, field, at string) string {
	sum := sha256.Sum256([]byte(subID + "\x00" + taskID + "\x00" + field + "\x00" + at))
	return "ev-" + hex.EncodeToString(sum[:16])
}

func day(t time.Time) time.Time { return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC) }

func mustDay(s string) time.Time {
	t, _ := time.Parse(dateLayout, s)
	return t
}

// str reads a JSON string value, "" for null or anything else.
func str(v json.RawMessage) string {
	var s string
	if json.Unmarshal(v, &s) != nil {
		return ""
	}
	return s
}

// set reports a value that is present and not null (nor an empty string).
func set(v json.RawMessage) bool {
	s := string(v)
	return s != "" && s != "null" && s != `""`
}
