package persons

import (
	"cmp"
	"encoding/json"
	"math"
	"slices"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Circles, being in touch and the days that come round every year (OpenSpec
// change people-in-touch, design D2): the twin of web/src/lib/touch.ts. Days are
// "YYYY-MM-DD"; today is the user's.

const (
	// MaxDue is how many people Today says it is time to hear from.
	MaxDue = 3
	// QuietDays is how long "not now" lasts.
	QuietDays = 7
	// SoonDays is how far ahead a date counts as coming up.
	SoonDays = 30
)

// Circles are the live circles in their order.
func Circles(rows []opsync.Entity) []opsync.Entity {
	var out []opsync.Entity
	for _, c := range rows {
		if !dead(c) && c.String("name") != "" {
			out = append(out, c)
		}
	}
	slices.SortFunc(out, func(a, c opsync.Entity) int {
		return cmp.Or(cmp.Compare(a.Number("position"), c.Number("position")), cmp.Compare(a.String("id"), c.String("id")))
	})
	return out
}

// InCircle reports whether a person is in a circle.
func InCircle(p, circle opsync.Entity) bool {
	var ids []string
	_ = json.Unmarshal(p["circle_ids"], &ids)
	return slices.Contains(ids, circle.String("id"))
}

// Every is how often to hear from a person, in days: the shortest rhythm of
// their circles, 0 for none.
func Every(p opsync.Entity, circles []opsync.Entity) float64 {
	var out float64
	for _, c := range circles {
		if every := c.Number("every"); every >= 1 && (out == 0 || every < out) && InCircle(p, c) {
			out = every
		}
	}
	return out
}

func dayNumber(day string) (int, bool) {
	t, err := time.Parse(time.DateOnly, day)
	return int(math.Floor(float64(t.Unix()) / 86400)), err == nil
}

// Heard is how many days ago the user heard from a person; ok is false when
// they never said so.
func Heard(p opsync.Entity, today string) (days int, ok bool) {
	on, known := dayNumber(p.String("heard_on"))
	now, valid := dayNumber(today)
	return now - on, known && valid
}

// Due is a person it is time to hear from.
type Due struct {
	Person opsync.Entity
	// Days since they were heard from or, when Heard is false, were added.
	Days  int
	Heard bool
	Every float64
}

// HearFrom lists the people whose rhythm has passed, the longest over it first.
// circles are live (Circles).
func HearFrom(people, circles []opsync.Entity, today string) []Due {
	now, ok := dayNumber(today)
	if !ok {
		return nil
	}
	var out []Due
	for _, p := range people {
		every := Every(p, circles)
		if every == 0 || p.String("quiet_until") > today {
			continue
		}
		days, heard := Heard(p, today)
		if !heard {
			days = now - int(math.Floor(p.Number("created_at")/86_400_000))
		}
		if float64(days) >= every {
			out = append(out, Due{p, days, heard, every})
		}
	}
	slices.SortStableFunc(out, func(a, c Due) int {
		return cmp.Or(cmp.Compare(float64(c.Days)/c.Every, float64(a.Days)/a.Every), cmp.Compare(a.Person.String("id"), c.Person.String("id")))
	})
	return out
}

// Dates are the days kept for a person, none for ciphertext.
func Dates(p opsync.Entity) []opsync.PersonDate {
	var out []opsync.PersonDate
	_ = json.Unmarshal(p["dates"], &out)
	return out
}

// Next is the next time a day comes round.
type Next struct {
	opsync.PersonDate
	On string
	// In is how many days ahead it is, 0 for today.
	In int
	// Years is how many it makes, 0 when the year is not known.
	Years int
}

// NextDates lists a person's days by which comes next.
func NextDates(p opsync.Entity, today string) []Next {
	now, err := time.Parse(time.DateOnly, today)
	if err != nil {
		return nil
	}
	var out []Next
	for _, d := range Dates(p) {
		year, month, day, ok := d.Day()
		if !ok {
			continue
		}
		in := func(y int) time.Time {
			// 29 February is on the 28th in a year without one.
			return time.Date(y, month, min(day, time.Date(y, month+1, 0, 0, 0, 0, 0, time.UTC).Day()), 0, 0, 0, 0, time.UTC)
		}
		on := in(max(now.Year(), year))
		if on.Before(now) {
			on = in(now.Year() + 1)
		}
		next := Next{PersonDate: d, On: on.Format(time.DateOnly), In: int(on.Sub(now).Hours() / 24)}
		if year > 0 {
			next.Years = on.Year() - year
		}
		out = append(out, next)
	}
	slices.SortStableFunc(out, func(a, c Next) int { return cmp.Compare(a.In, c.In) })
	return out
}
