package zoned

import (
	"encoding/json"
	"regexp"
	"strconv"
	"time"
)

// A relative reminder typed as a time of day keeps that time (OpenSpec change
// reminder-keeps-time, design D1-D3): at_time is the wall time it was typed
// with. When its task's due changes, its offset is written again so it lands at
// that wall time, the same number of days from the due as before. Mirrors
// web/src/lib/reminderAtTime.ts.

var clockRE = regexp.MustCompile(`^([01]\d|2[0-3]):([0-5]\d)$`)

func clockMinutes(hhmm string) (int64, bool) {
	m := clockRE.FindStringSubmatch(hhmm)
	if m == nil {
		return 0, false
	}
	h, _ := strconv.Atoi(m[1])
	mm, _ := strconv.Atoi(m[2])
	return int64(h*60 + mm), true
}

// anchor is the due's wall minutes in its day: its time, 09:00 for a date only.
func anchor(d *Due) int64 {
	if d != nil && d.Time != nil {
		if m, ok := clockMinutes(*d.Time); ok {
			return m
		}
	}
	return 9 * 60
}

// AtTimeOffset is the offset that puts a reminder at atTime on the same day,
// counted from the due, as its offset did: the due's old time is not needed,
// since at_time minus the offset is it, up to whole days (design D2).
func AtTimeOffset(offset, at int64, newDue *Due) int64 {
	d := offset - at
	days := d / 1440
	if d%1440 != 0 && d > 0 {
		days++ // ceil: the day the old due's time, in [0, 24h), gives
	}
	return days*1440 + at - anchor(newDue)
}

// KeptOffset is the offset_minutes a relative reminder with at_time takes once
// its due is newDue, and whether it changes. A reminder whose fire_at no longer
// shows at_time in loc (an app without at_time moved it) is left (design D3).
func KeptOffset(kind string, atTime, fireAt, offset json.RawMessage, newDue *Due, loc *time.Location) (json.RawMessage, bool) {
	var at string
	var off int64
	if kind != "relative" || newDue == nil || json.Unmarshal(atTime, &at) != nil || json.Unmarshal(offset, &off) != nil {
		return nil, false
	}
	atMin, ok := clockMinutes(at)
	if !ok {
		return nil, false
	}
	var fire *int64
	if json.Unmarshal(fireAt, &fire) == nil && fire != nil {
		where := loc
		if newDue.TZ != nil {
			if z, err := time.LoadLocation(*newDue.TZ); err == nil {
				where = z
			}
		}
		if where == nil {
			where = time.UTC
		}
		if t := time.UnixMilli(*fire).In(where); int64(t.Hour()*60+t.Minute()) != atMin {
			return nil, false
		}
	}
	next := AtTimeOffset(off, atMin, newDue)
	if next == off {
		return nil, false
	}
	raw, _ := json.Marshal(next)
	return raw, true
}
