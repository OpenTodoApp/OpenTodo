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
	// MaxEvery is the longest rhythm, in days.
	MaxEvery = 3650
	// PauseDays is how long a pause lasts when no day is given.
	PauseDays = 7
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

// InCircle reports whether a person was put in a circle; nobody is put in one
// that fills itself (Around.Members).
func InCircle(p, circle opsync.Entity) bool {
	return !Smart(circle) && slices.Contains(CircleIDs(p), circle.String("id"))
}

// CircleIDs are the circles a person is in, deleted ones included.
func CircleIDs(p opsync.Entity) []string {
	var ids []string
	_ = json.Unmarshal(p["circle_ids"], &ids)
	return ids
}

// Away reports whether a person is archived or has died: nothing asks to hear
// from them and their days do not come round (people-archive D2).
func Away(p opsync.Entity) bool { return p.Bool("archived") || p.String("died_on") != "" }

// DiedOK reports whether a value says when somebody died: "" while they live, a
// day, a year, or "yes" when it is not known.
func DiedOK(on string) bool {
	if on == "" || on == "yes" {
		return true
	}
	if len(on) == len("2021") {
		on += "-01-01"
	}
	year, _, _, ok := opsync.PersonDate{Date: on}.Day()
	return ok && year > 0
}

// Every is how often to hear from a person, in days: their own rhythm, else the
// shortest of their circles; 0 for none, and for who is away.
func Every(p opsync.Entity, circles []opsync.Entity) float64 {
	return rhythm(p, rhythms(circles))
}

// rhythms are the days between two times by circle, without those that have none.
func rhythms(circles []opsync.Entity) map[string]float64 {
	out := map[string]float64{}
	for _, c := range circles {
		if every := c.Number("every"); every >= 1 && !Smart(c) {
			out[c.String("id")] = every
		}
	}
	return out
}

// EveryOK reports whether days can be a rhythm: whole, 0 for never.
func EveryOK(days float64) bool {
	return days == math.Trunc(days) && days >= 0 && days <= MaxEvery
}

// OwnRhythm is a person's own days between two times, whatever their circles
// say; ok is false when they go by their circles.
func OwnRhythm(p opsync.Entity) (days float64, ok bool) {
	return max(0, p.Number("every")), !opsync.IsNull(p["every"])
}

func rhythm(p opsync.Entity, rhythms map[string]float64) float64 {
	if Away(p) {
		return 0
	}
	if own, ok := OwnRhythm(p); ok {
		return own
	}
	var out float64
	for _, id := range CircleIDs(p) {
		if every := rhythms[id]; every > 0 && (out == 0 || every < out) {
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

// since is how many days ago they were heard from or, when heard is false, were added.
func since(p opsync.Entity, today string, zone *time.Location) (days int, heard, ok bool) {
	if days, heard = Heard(p, today); heard {
		return days, true, true
	}
	now, ok := dayNumber(today)
	added, _ := dayNumber(time.UnixMilli(int64(p.Number("created_at"))).In(zone).Format(time.DateOnly))
	return now - added, false, ok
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
// circles are live (Circles), zone is the user's, for the day someone was added.
func HearFrom(people, circles []opsync.Entity, today string, zone *time.Location) []Due {
	var out []Due
	every := rhythms(circles)
	for _, p := range people {
		every := rhythm(p, every)
		if every == 0 || p.String("quiet_until") > today {
			continue
		}
		if days, heard, ok := since(p, today, zone); ok && float64(days) >= every {
			out = append(out, Due{p, days, heard, every})
		}
	}
	slices.SortStableFunc(out, func(a, c Due) int {
		return cmp.Or(cmp.Compare(float64(c.Days)/c.Every, float64(a.Days)/a.Every), cmp.Compare(a.Person.String("id"), c.Person.String("id")))
	})
	return out
}

// Ways are how to reach a person, none for ciphertext.
func Ways(p opsync.Entity) []opsync.PersonWay {
	var out []opsync.PersonWay
	_ = json.Unmarshal(p["ways"], &out)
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

// Coming are the days of a person's that come round, none for who is away.
func Coming(p opsync.Entity, today string) []Next {
	if Away(p) {
		return nil
	}
	return NextDates(p, today)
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
		next := Next{PersonDate: d, On: on.Format(time.DateOnly), In: int((on.Unix() - now.Unix()) / 86400)}
		if year > 0 {
			next.Years = on.Year() - year
		}
		out = append(out, next)
	}
	slices.SortStableFunc(out, func(a, c Next) int { return cmp.Compare(a.In, c.In) })
	return out
}
