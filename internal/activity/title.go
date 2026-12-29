package activity

import (
	"encoding/json"
	"sort"
)

// TitleOp is one title operation of a task, as TitleThen needs it. From is the
// old value a device knows (nil when unknown); the server never has it.
type TitleOp struct {
	Value  json.RawMessage `json:"value"`
	TS     int64           `json:"ts"`
	Device string          `json:"device"`
	From   json.RawMessage `json:"from,omitempty"`
}

// SortTitleOps orders title ops by (ts, device), keeping input order for ties:
// the order last-writer-wins resolves them in.
func SortTitleOps(ops []TitleOp) {
	sort.SliceStable(ops, func(i, j int) bool {
		if ops[i].TS != ops[j].TS {
			return ops[i].TS < ops[j].TS
		}
		return ops[i].Device < ops[j].Device
	})
}

// TitleThen is the title a task had at an event's time (OpenSpec
// activity-title-then, design D2), from the task's title ops sorted by
// SortTitleOps, or "" when unknown:
//
//  1. a task event that changed the title gives that change's new value
//     (it comes first: an event folds ops within Window and takes the first
//     op's ts, so its own rename may be later than ev.TS);
//  2. else the value of the last title op at or before the event;
//  3. else the known old value of the first title op after it;
//  4. else unknown.
//
// An empty title is unknown. web/src/lib/activityTitles.ts implements the
// same rule; the fixture's titles cases pin both.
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
	if before == nil {
		return ""
	}
	return text(before.Value)
}

func text(v json.RawMessage) string {
	var s string
	if len(v) == 0 || json.Unmarshal(v, &s) != nil {
		return ""
	}
	return s
}
