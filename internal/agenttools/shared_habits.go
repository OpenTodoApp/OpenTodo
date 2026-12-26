package agenttools

import (
	"context"
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// What a habit partner sees (OpenSpec change habit-partners, design D1, D5).
// The doer's rows are read here and only this view leaves: no notes, check-in
// notes, anchor, tiny version, project or ids.

// SharedDay is one of the last seven days; blank days (not scheduled, or
// before the habit began) are listed too, so there are always seven.
type SharedDay struct {
	Date  string `json:"date"`
	State string `json:"state"`
}

// SharedHabit is a habit as its partner sees it.
type SharedHabit struct {
	Title    string      `json:"title"`
	Color    string      `json:"color"`
	Rule     string      `json:"rule"`
	Target   int         `json:"target,omitempty"`
	Period   string      `json:"period,omitempty"`
	Amount   float64     `json:"amount,omitempty"`
	Unit     string      `json:"unit,omitempty"`
	Streak   int         `json:"streak"`
	KeptDays int         `json:"kept_days"`
	Today    string      `json:"today"`
	State    string      `json:"today_state"`
	Days     []SharedDay `json:"days"`

	// Kept are the dates kept from the asked date on, for days together.
	Kept map[string]bool `json:"-"`
	// Copy are the fields a new habit takes when the partner does it too (D3).
	Copy map[string]json.RawMessage `json:"-"`
}

// copiedHabitFields are what a partner's own copy of a habit starts with.
var copiedHabitFields = []string{"title", "recurrence", "habit_color", "habit_target", "habit_period", "habit_amount", "habit_step", "habit_unit", "habit_ask"}

// SharedHabits reads habits of userID for a partner. asks maps each habit id to
// the first date Kept covers ("" for none). An id is absent from the answer
// when there is nothing to show: the habit is gone or no longer one, is in a
// shared project, or is encrypted.
func (r *Registry) SharedHabits(ctx context.Context, userID string, asks map[string]string) (map[string]*SharedHabit, error) {
	direct := *r
	direct.exclusions = nil
	today, _, err := direct.habitToday(ctx, userID, args{})
	if err != nil {
		return nil, err
	}
	snap, err := direct.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	opts, err := direct.habitOptions(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := map[string]*SharedHabit{}
	for id, since := range asks {
		if h := snap.sharedHabit(id, since, today, opts); h != nil {
			out[id] = h
		}
	}
	return out, nil
}

func (snap *snapshot) sharedHabit(id, since, today string, opts habits.Options) *SharedHabit {
	id = snap.newestPiece(id)
	t := snap.task(id)
	if t == nil || !habits.IsOpen(t) {
		return nil
	}
	if _, ok := habits.Rule(t); !ok {
		return nil
	}
	if _, shared := snap.shared[t.String("project_id")]; shared {
		return nil
	}
	v := habits.View(id, t, snap.tasks, today, habitText, opts)
	if v.Encrypted || v.Untrusted.Unit == habits.Encrypted {
		return nil
	}
	h := &SharedHabit{Title: v.Untrusted.Title, Color: t.String("habit_color"), Rule: v.Rule, Target: v.Target, Period: v.Period, Amount: v.Amount, Unit: v.Untrusted.Unit,
		Streak: v.Streak, KeptDays: v.KeptDays, Today: today, Days: []SharedDay{}, Kept: map[string]bool{}, Copy: map[string]json.RawMessage{}}
	for _, d := range habits.DaysWith(id, t, snap.tasks, habits.AddDays(today, -6), today, today, opts) {
		// As the doer's screens show an overdue habit: its open days before today
		// read as missed and today as pending.
		if d.State == habits.Pending || d.State == habits.Upcoming {
			d.State = habits.Pending
			if d.Date < today {
				d.State = habits.Missed
			}
		}
		h.State = d.State
		h.Days = append(h.Days, SharedDay(d))
	}
	if since != "" {
		for _, d := range habits.DaysWith(id, t, snap.tasks, since, today, today, opts) {
			if d.State == habits.Done || d.State == habits.Tiny {
				h.Kept[d.Date] = true
			}
		}
	}
	for _, f := range copiedHabitFields {
		if raw, ok := t[f]; ok && !opsync.IsNull(raw) {
			h.Copy[f] = raw
		}
	}
	return h
}

// newestPiece follows a habit whose schedule was changed from a date on: the
// later piece continues it under another id (series-split).
func (snap *snapshot) newestPiece(id string) string {
	next := map[string]string{}
	for _, t := range snap.tasks {
		if s, ok := opsync.DecodeSplitFrom(t["split_from"]); ok && !t.Deleted() {
			next[s.Series] = t.String("id")
		}
	}
	for range len(next) {
		n, ok := next[id]
		if !ok {
			break
		}
		id = n
	}
	return id
}
