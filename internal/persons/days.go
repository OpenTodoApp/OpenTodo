package persons

import (
	"cmp"
	"slices"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Reminders of a person's days (OpenSpec change people-day-reminders): each is
// a task that repeats every year, linked to the person as Day. The twin of
// web/src/lib/dayReminders.ts.

// MaxDaysBefore is how long before a day its reminder may come.
const MaxDaysBefore = 60

// DayTask is the live task of one of a person's days.
type DayTask struct {
	Person string
	// Label is what the day is, "" for the birthday.
	Label string
	Task  opsync.Entity
}

// DayTasks are the open tasks made for people's days, the newest first.
func (b *Book) DayTasks(tasks []opsync.Entity) []DayTask {
	var out []DayTask
	for _, t := range tasks {
		if dead(t) || t.Number("completed_at") != 0 {
			continue
		}
		for _, l := range b.links[t.String("id")] {
			if Role(l.role) == Day {
				out = append(out, DayTask{l.person, l.name, t})
			}
		}
	}
	slices.SortStableFunc(out, func(a, c DayTask) int { return cmp.Compare(c.Task.Number("created_at"), a.Task.Number("created_at")) })
	return out
}

// DayTitle names the task of a day.
func DayTitle(name, label string) string {
	if label == "" {
		return name + "’s birthday"
	}
	return name + ": " + label
}
