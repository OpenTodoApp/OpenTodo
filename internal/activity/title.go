package activity

import (
	"encoding/json"
	"sort"
)

// TitleOp is one title operation of a task, as TitleThen needs it. From is the
// value it replaced when the reader knows it (a device's local record); the
// server never knows it and leaves it empty.
type TitleOp struct {
	Value  json.RawMessage `json:"value"`
	From   json.RawMessage `json:"from,omitempty"`
	TS     int64           `json:"ts"`
	Device string          `json:"device"`
}

// SortTitleOps orders title ops by (ts, device), the order last-writer-wins
// resolves them in, keeping input order for ties.
func SortTitleOps(ops []TitleOp) {
	sort.SliceStable(ops, func(i, j int) bool {
		if ops[i].TS != ops[j].TS {
			return ops[i].TS < ops[j].TS
		}
		return ops[i].Device < ops[j].Device
	})
}

// TitleThen is the title an event's task had at the event's time (OpenSpec
// change activity-title-then, design D2), from the task's title ops sorted by
// SortTitleOps; "" when unknown. web/src/lib/activityTitles.ts titleThen is the same
// rule, and both run the fixture's "titles" cases.
//
//  1. a task event that changed the title gives the title it set;
//  2. else the last title op at or before the event's ts;
//  3. else the known old value of the first title op after it;
//  4. else unknown. An empty title is unknown.
func TitleThen(ev Event, ops []TitleOp) string {
	if ev.Entity == "task" {
		for _, c := range ev.Changes {
			if c.Field == "title" {
				return text(c.To)
			}
		}
	}
	var before *TitleOp
	for i := range ops {
		if ops[i].TS > ev.TS {
			if before != nil {
				return text(before.Value)
			}
			return text(ops[i].From)
		}
		before = &ops[i]
	}
	if before != nil {
		return text(before.Value)
	}
	return ""
}

func text(v json.RawMessage) string {
	var s string
	if len(v) == 0 || json.Unmarshal(v, &s) != nil {
		return ""
	}
	return s
}
