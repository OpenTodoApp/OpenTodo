package importer

import (
	"encoding/json"
	"maps"
	"slices"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// KindHabitTally is an amount habit's count for a day (habit-targets D2),
// written by a habit import with the device "import".
const KindHabitTally = "habit_tally"

// Habits from another app (OpenSpec change ticktick-habits-import, design
// D2): a row with a Habit is a habit series, written with the habit fields;
// each check-in is the occurrence record the app writes when a day is logged,
// and an amount habit's day count is its tally.

// habitDue moves a habit's first open date past the days its log already
// holds, so today's check-in is not offered again.
func habitDue(row Row, due *Due) *Due {
	if row.Habit == nil || due == nil {
		return due
	}
	rule, err := recurrence.Parse(row.Recurrence)
	if err != nil {
		return due
	}
	logged := map[string]bool{}
	for _, c := range row.Habit.CheckIns {
		if c.Done || c.Skipped {
			logged[c.Date] = true
		}
	}
	d := due.Date
	for range 400 {
		if !logged[d] {
			break
		}
		next, err := rule.First(habits.AddDays(d, 1))
		if err != nil {
			break
		}
		d = next
	}
	return &Due{Date: d, Time: due.Time}
}

// habitFields are a habit series' own fields.
func (pl *planner) habitFields(h *Habit) []field {
	fields := []field{{"habit", raw(true)}}
	if h.Target > 0 {
		fields = append(fields, field{"habit_target", raw(h.Target)}, field{"habit_period", raw(h.Period)})
	}
	if h.Amount > 0 {
		fields = append(fields, field{"habit_amount", raw(h.Amount)}, field{"habit_step", raw(1)})
		if h.Unit != "" {
			fields = append(fields, field{"habit_unit", raw(h.Unit)})
		}
	}
	if h.Graduated {
		at := pl.now
		if last := lastCheckIn(h); last > 0 && last < pl.now {
			at = last
		}
		fields = append(fields, field{"habit_graduated_at", raw(at)})
	}
	return fields
}

// lastCheckIn is the time of the habit's latest logged day, 0 for none.
func lastCheckIn(h *Habit) int64 {
	var last int64
	for _, c := range h.CheckIns {
		if c.At > last {
			last = c.At
		}
	}
	return last
}

// habitRecords are the occurrence records and tallies of a created habit
// series id, whose fields are series. A day after today is left out.
func (pl *planner) habitRecords(id string, series []field, h *Habit, res *RowResult) []change {
	row := opsync.Entity{"id": raw(id)}
	for _, f := range series {
		row[f.name] = f.value
	}
	today := time.UnixMilli(pl.now).In(pl.opts.Location()).Format(time.DateOnly)
	var out []change
	future := 0
	for _, c := range h.CheckIns {
		if c.Date > today {
			future++
			continue
		}
		at := c.At
		if at <= 0 || at > pl.now {
			at = pl.now
		}
		if h.Amount > 0 && c.Count > 0 {
			tid := habits.TallyID(id, c.Date, Device)
			out = append(out, change{entity: KindHabitTally, id: tid, created: true, fields: []field{
				{"series_id", raw(id)}, {"date", raw(c.Date)}, {"device", raw(Device)},
				{"count", raw(c.Count)}, {"created_at", raw(at)}, {"deleted_at", json.RawMessage("null")},
			}})
		}
		if !c.Done && !c.Skipped {
			continue
		}
		rec := opsync.HabitRecordFields(row, id, c.Date, at)
		rec["completed_at"] = raw(at)
		rec["skipped"] = raw(c.Skipped)
		rec["tiny"] = raw(false)
		if c.Note != "" {
			rec["description"] = raw(c.Note)
		}
		rid := opsync.OccurrenceID(id, c.Date)
		fields := make([]field, 0, len(rec))
		for _, k := range slices.Sorted(maps.Keys(rec)) {
			fields = append(fields, field{k, rec[k]})
		}
		if err := validateFields(KindTask, rid, fields); err != nil {
			res.Warnings = append(res.Warnings, "check-in of "+c.Date+" skipped: "+err.Error())
			continue
		}
		out = append(out, change{entity: KindTask, id: rid, fields: fields, created: true})
	}
	if future > 0 {
		res.Warnings = append(res.Warnings, "check-ins after today skipped")
	}
	return out
}
