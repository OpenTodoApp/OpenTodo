package sync

import (
	"context"

	"github.com/OpenTodoApp/opentodo/internal/activity"
)

// FeedFilter is what a feed page keeps: events by Actor (when set), of a feed
// category in Kinds (when not empty), From..To inclusive (Unix ms). Shared by
// the activity routes and the list_activity tool (mcp-activity-changes D1).
type FeedFilter struct {
	Actor    string
	Kinds    map[string]bool
	From, To int64
	// Also, when set, must keep the event too; project is its project ("" for
	// the Inbox). The list_activity tool drops kept-away projects with it.
	Also func(e activity.Event, project string) bool
}

// Keeps reports whether the filter keeps an event.
func (f FeedFilter) Keeps(e activity.Event) bool {
	return (f.Actor == "" || e.Actor == f.Actor) && (len(f.Kinds) == 0 || f.Kinds[activity.FeedKindOf(e.Kind)]) &&
		e.TS >= f.From && e.TS <= f.To
}

// ActivityInput converts ops into the activity rule's input.
func ActivityInput(ops []Op) []activity.Op {
	in := make([]activity.Op, len(ops))
	for i, o := range ops {
		in[i] = activity.Op{ID: o.ID, Seq: o.Seq, Actor: o.Actor, Entity: o.Entity, EntityID: o.EntityID, Field: o.Field, Value: o.Value, TS: o.TS, Device: o.Device}
	}
	return in
}

// FeedPage computes one page of a feed (server-query-costs): it reads the
// reader's entities newest first, a few more each round, until the events
// known for certain (those at or after the reader's bound) fill the page and
// show whether another follows. The result is the page that deriving every
// project's whole history would give. It returns the page, the next cursor
// ("" for none) and each event's project ("" for the Inbox).
func FeedPage(ctx context.Context, open func(upTo int64) (*FeedReader, error), f FeedFilter, cursor string, limit int) ([]activity.Event, string, map[string]string, error) {
	upTo, curTS, curID := f.To, int64(0), ""
	if cursor != "" {
		var err error
		if curTS, curID, err = activity.ParseCursor(cursor); err != nil {
			return nil, "", nil, err
		}
		// An event at or before the cursor starts at an op at or before it.
		upTo = min(upTo, curTS)
	}
	reader, err := open(upTo)
	if err != nil {
		return nil, "", nil, err
	}
	projectOf := map[string]string{}
	var events []activity.Event
	for n := limit + 1; ; n *= 2 {
		byProject, bound, done, err := reader.Next(ctx, n)
		if err != nil {
			return nil, "", nil, err
		}
		for pid, ops := range byProject {
			for _, e := range activity.Derive(ActivityInput(ops), nil) {
				if !f.Keeps(e) || (f.Also != nil && !f.Also(e, pid)) {
					continue
				}
				projectOf[e.ID] = pid
				events = append(events, e)
			}
		}
		// Every entity left has its latest op before bound: none before from
		// can add an event.
		if done || bound < f.From {
			break
		}
		known := 0
		for _, e := range events {
			if e.TS >= bound && (cursor == "" || activity.Before(e, curTS, curID)) {
				known++
			}
		}
		// More than a page of certain events after the cursor: the page and
		// whether another follows are all among them (they sort first).
		if known > limit {
			break
		}
	}
	activity.Newest(events)
	page, next, err := activity.Page(events, cursor, limit)
	return page, next, projectOf, err
}
