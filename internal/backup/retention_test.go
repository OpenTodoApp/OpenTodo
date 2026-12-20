package backup

import (
	"slices"
	"testing"
	"time"
)

// TestRetentionTiers covers the hourly, daily and weekly keep rules: an archive
// is kept when any rule keeps it, the age limit still removes older ones, and
// the newest archive and the one just written always stay.
func TestRetentionTiers(t *testing.T) {
	utc := time.UTC
	plus2 := time.FixedZone("UTC+2", 2*3600)
	at := func(y int, mo time.Month, d, h, mi int) time.Time { return time.Date(y, mo, d, h, mi, 0, 0, utc) }
	name := func(t time.Time) string { return ArchiveName(t, "abcdef01", true, false) }
	// hourly: an archive every hour from start for n hours.
	hourly := func(start time.Time, n int) []time.Time {
		var out []time.Time
		for i := range n {
			out = append(out, start.Add(time.Duration(i)*time.Hour))
		}
		return out
	}
	newestEachDay := func(ts []time.Time) []time.Time {
		var out []time.Time
		for i, x := range ts {
			if i == len(ts)-1 || ts[i+1].Day() != x.Day() {
				out = append(out, x)
			}
		}
		return out
	}
	threeDays := hourly(at(2026, 10, 7, 0, 5), 72) // Oct 7 00:05 … Oct 9 23:05

	cases := []struct {
		name     string
		archives []time.Time
		pol      Retention
		loc      *time.Location
		now      time.Time
		written  time.Time // zero: the newest archive
		keep     []time.Time
	}{
		{
			name:     "tiers off: keep last only",
			archives: threeDays, pol: Retention{KeepLast: 5}, now: at(2026, 10, 10, 0, 0),
			keep: threeDays[67:],
		},
		{
			name:     "24 hourly + 3 daily",
			archives: threeDays, pol: Retention{KeepLast: 1, KeepHourly: 24, KeepDaily: 3}, now: at(2026, 10, 10, 0, 0),
			keep: append(newestEachDay(threeDays)[:2], threeDays[48:]...),
		},
		{
			name:     "keep last and tiers combine",
			archives: threeDays, pol: Retention{KeepLast: 3, KeepDaily: 2}, now: at(2026, 10, 10, 0, 0),
			keep: []time.Time{threeDays[47], threeDays[69], threeDays[70], threeDays[71]},
		},
		{
			name: "daily counts days that have an archive",
			archives: []time.Time{at(2026, 10, 1, 3, 0), at(2026, 10, 5, 3, 0), at(2026, 10, 5, 9, 0),
				at(2026, 10, 9, 3, 0), at(2026, 10, 10, 3, 0)},
			pol: Retention{KeepLast: 1, KeepDaily: 3}, now: at(2026, 10, 10, 4, 0),
			keep: []time.Time{at(2026, 10, 5, 9, 0), at(2026, 10, 9, 3, 0), at(2026, 10, 10, 3, 0)},
		},
		{
			name:     "days follow the server's zone (UTC)",
			archives: []time.Time{at(2026, 10, 9, 20, 30), at(2026, 10, 9, 21, 30), at(2026, 10, 9, 22, 30)},
			pol:      Retention{KeepLast: 1, KeepDaily: 2}, loc: utc, now: at(2026, 10, 9, 23, 0),
			keep: []time.Time{at(2026, 10, 9, 22, 30)},
		},
		{
			name:     "days follow the server's zone (UTC+2)",
			archives: []time.Time{at(2026, 10, 9, 20, 30), at(2026, 10, 9, 21, 30), at(2026, 10, 9, 22, 30)},
			pol:      Retention{KeepLast: 1, KeepDaily: 2}, loc: plus2, now: at(2026, 10, 9, 23, 0),
			keep: []time.Time{at(2026, 10, 9, 21, 30), at(2026, 10, 9, 22, 30)},
		},
		{
			name: "weekly uses ISO weeks across the new year",
			// Dec 28 2026 is a Monday (ISO week 53); Jan 4 2027 starts week 1.
			archives: []time.Time{at(2026, 12, 20, 3, 0), at(2026, 12, 27, 3, 0), at(2026, 12, 28, 3, 0),
				at(2027, 1, 3, 3, 0), at(2027, 1, 4, 3, 0)},
			pol: Retention{KeepLast: 1, KeepWeekly: 3}, now: at(2027, 1, 4, 4, 0),
			keep: []time.Time{at(2026, 12, 27, 3, 0), at(2027, 1, 3, 3, 0), at(2027, 1, 4, 3, 0)},
		},
		{
			name: "age limit still removes tier keeps",
			archives: []time.Time{at(2026, 9, 1, 3, 0), at(2026, 9, 20, 3, 0), at(2026, 10, 1, 3, 0),
				at(2026, 10, 9, 3, 0)},
			pol: Retention{KeepLast: 1, KeepDaily: 10, MaxAgeDays: 14}, now: at(2026, 10, 10, 0, 0),
			keep: []time.Time{at(2026, 10, 1, 3, 0), at(2026, 10, 9, 3, 0)},
		},
		{
			name:     "newest survives the age limit",
			archives: []time.Time{at(2026, 1, 1, 3, 0), at(2026, 1, 2, 3, 0)},
			pol:      Retention{KeepLast: 1, KeepHourly: 5, MaxAgeDays: 1}, now: at(2026, 10, 10, 0, 0),
			keep: []time.Time{at(2026, 1, 2, 3, 0)},
		},
		{
			name:     "the archive just written stays even when it is not the newest",
			archives: []time.Time{at(2026, 10, 9, 1, 0), at(2026, 10, 9, 2, 0), at(2026, 10, 9, 3, 0)},
			pol:      Retention{KeepLast: 1, KeepDaily: 1}, now: at(2026, 10, 9, 4, 0),
			written: at(2026, 10, 9, 1, 0),
			keep:    []time.Time{at(2026, 10, 9, 1, 0), at(2026, 10, 9, 3, 0)},
		},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			list := objs("notes.txt", "opentodo-probe-1.txt")
			for _, a := range c.archives {
				list = append(list, Object{Name: name(a)})
			}
			written := c.written
			if written.IsZero() {
				written = c.archives[len(c.archives)-1]
			}
			loc := c.loc
			if loc == nil {
				loc = utc
			}
			got := retentionVictims(list, c.pol, name(written), c.now, loc)
			var want []string
			for _, a := range c.archives {
				if !slices.ContainsFunc(c.keep, a.Equal) {
					want = append(want, name(a))
				}
			}
			slices.Sort(got)
			slices.Sort(want)
			if !slices.Equal(got, want) {
				t.Fatalf("victims:\n got  %v\n want %v", got, want)
			}
		})
	}
}
