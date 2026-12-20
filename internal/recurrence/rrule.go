package recurrence

import (
	"sort"
	"strconv"
	"strings"
)

// iCalendar RRULE conversion (OpenSpec change caldav). This is server-only: the
// web client never sees RRULE text, so there is no TypeScript mirror. Rules map
// to the RRULE that produces the same calendar dates from the task's due date;
// RRULEs map back only when the grammar can express them exactly.

var rruleDays = [...]string{"", "MO", "TU", "WE", "TH", "FR", "SA", "SU"}

var freqOf = [...]string{"DAILY", "WEEKLY", "MONTHLY", "YEARLY"}

// RRULE returns the RRULE value equivalent to r. Completion-relative rules
// return the RRULE of their interval: a calendar client shows a plain repetition
// and the server keeps the rule (see FromRRULE and the caldav mapping).
func (r Rule) RRULE() string {
	parts := []string{}
	switch r.kind {
	case kInterval:
		parts = append(parts, "FREQ="+freqOf[r.unit])
		if r.interval > 1 {
			parts = append(parts, "INTERVAL="+strconv.Itoa(r.interval))
		}
	case kWeekday, kWeekdays:
		parts = append(parts, "FREQ=WEEKLY")
		if r.interval > 1 {
			parts = append(parts, "INTERVAL="+strconv.Itoa(r.interval))
		}
		parts = append(parts, "BYDAY="+dayList(r.days))
	case kMonthDay:
		days := []string{}
		for _, d := range monthDayList(r.monthDays) {
			days = append(days, strconv.Itoa(d))
		}
		parts = append(parts, "FREQ=MONTHLY", "BYMONTHDAY="+strings.Join(days, ","))
	case kLastDay:
		parts = append(parts, "FREQ=MONTHLY")
		if r.interval > 1 {
			parts = append(parts, "INTERVAL="+strconv.Itoa(r.interval))
		}
		parts = append(parts, "BYMONTHDAY=-1")
	case kWorkday:
		parts = append(parts, "FREQ=MONTHLY")
		if r.interval > 1 {
			parts = append(parts, "INTERVAL="+strconv.Itoa(r.interval))
		}
		parts = append(parts, "BYDAY=MO,TU,WE,TH,FR", "BYSETPOS="+strconv.Itoa(r.ordinal))
	case kNthWeekday:
		if r.month > 0 {
			// every last sunday of march (yearly-weekday-of-month D2).
			parts = append(parts, "FREQ=YEARLY", "BYMONTH="+strconv.Itoa(r.month), "BYDAY="+strconv.Itoa(r.ordinal)+rruleDays[r.weekday])
			break
		}
		parts = append(parts, "FREQ=MONTHLY")
		if r.interval > 1 {
			parts = append(parts, "INTERVAL="+strconv.Itoa(r.interval))
		}
		parts = append(parts, "BYDAY="+strconv.Itoa(r.ordinal)+rruleDays[r.weekday])
	}
	if r.until != "" {
		parts = append(parts, "UNTIL="+strings.ReplaceAll(r.until, "-", ""))
	}
	if r.count > 0 {
		parts = append(parts, "COUNT="+strconv.Itoa(r.count))
	}
	return strings.Join(parts, ";")
}

// RRULEUntil is RRULE with COUNT replaced by UNTIL=until (YYYY-MM-DD) when
// until is set: a `for N times` rule served from its current occurrence ends on
// the date of its last remaining occurrence (OpenSpec change series-exceptions,
// design D10), and an earlier UNTIL tightens a later one (a piece of a split
// series ends the day before the next piece, series-split D7). An empty until is RRULE.
func (r Rule) RRULEUntil(until string) string {
	if until == "" {
		return r.RRULE()
	}
	c := r
	c.count = 0
	if c.until == "" || until < c.until {
		c.until = until
	}
	return c.RRULE()
}

// RRULEEarlier is the RRULE whose dates are each of r's dates moved days
// earlier: the first days of a recurring span whose do-on dates follow r
// (OpenSpec change multi-day-tasks, design D7), UNTIL moved with them. ok is
// false when an RRULE cannot say it exactly (rules by month or year).
func (r Rule) RRULEEarlier(days int) (rrule string, ok bool) {
	c := r
	switch r.kind {
	case kInterval:
		if r.unit != uDay && r.unit != uWeek {
			return "", false
		}
	case kWeekday, kWeekdays:
		if r.interval > 1 {
			// Days moved across a Monday change their week: not one RRULE.
			return "", false
		}
		c.days = 0
		for wd := 1; wd <= 7; wd++ {
			if r.days&(1<<wd) != 0 {
				c.days |= 1 << ((((wd-1-days)%7)+7)%7 + 1)
			}
		}
	default:
		return "", false
	}
	if c.until != "" {
		c.until = AddDays(c.until, -days)
	}
	return c.RRULE(), true
}

func dayList(mask uint8) string {
	var out []string
	for wd := 1; wd <= 7; wd++ {
		if mask&(1<<wd) != 0 {
			out = append(out, rruleDays[wd])
		}
	}
	return strings.Join(out, ",")
}

// SameRRULE reports whether two RRULE values describe the same rule, ignoring
// part order, letter case, WKST and a default INTERVAL=1.
func SameRRULE(a, b string) bool {
	pa, ea := rruleParts(a)
	pb, eb := rruleParts(b)
	if ea != nil || eb != nil || len(pa) != len(pb) {
		return false
	}
	for k, v := range pa {
		if pb[k] != v {
			return false
		}
	}
	return true
}

func rruleParts(s string) (map[string]string, error) {
	out := map[string]string{}
	for part := range strings.SplitSeq(strings.TrimSpace(s), ";") {
		if part == "" {
			continue
		}
		k, v, ok := strings.Cut(part, "=")
		if !ok {
			return nil, fail("RRULE part %q has no value", part)
		}
		k, v = strings.ToUpper(strings.TrimSpace(k)), strings.ToUpper(strings.TrimSpace(v))
		if _, dup := out[k]; dup {
			return nil, fail("RRULE repeats %s", k)
		}
		out[k] = v
	}
	delete(out, "WKST")
	if out["INTERVAL"] == "1" {
		delete(out, "INTERVAL")
	}
	if u, ok := out["UNTIL"]; ok && len(u) > 8 {
		out["UNTIL"] = u[:8] // a date-time UNTIL bounds the same calendar date
	}
	if d, ok := out["BYDAY"]; ok {
		days := strings.Split(d, ",")
		sort.Strings(days)
		out["BYDAY"] = strings.Join(days, ",")
	}
	return out, nil
}

// FromRRULE converts an RRULE value into a rule when the grammar expresses it
// exactly. due is the task's due date ("YYYY-MM-DD" or ""), the series anchor: an
// RRULE that only restates the anchor (FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=<due's
// day>) is accepted as the plain interval, and so is FREQ=WEEKLY;INTERVAL=2;BYDAY=SA
// on a Saturday due date (Compatible); on another due date, or without one, it is
// `every 2 weeks on saturday`. ok is false for anything else
// (hourly rules, BYHOUR, several ordinals, BYSETPOS other than the 1st to 4th or last weekday…).
func FromRRULE(value, due string) (rule Rule, ok bool) {
	p, err := rruleParts(value)
	if err != nil {
		return Rule{}, false
	}
	var r Rule
	interval := 1
	if v, has := p["INTERVAL"]; has {
		n, ok := positiveInt(v, MaxInterval)
		if !ok {
			return Rule{}, false
		}
		interval = n
	}
	if v, has := p["UNTIL"]; has {
		if len(v) != 8 || !isNumber(v) {
			return Rule{}, false
		}
		d := v[:4] + "-" + v[4:6] + "-" + v[6:8]
		if _, ok := parseDate(d); !ok {
			return Rule{}, false
		}
		r.until = d
	}
	if v, has := p["COUNT"]; has {
		n, ok := positiveInt(v, MaxCount)
		if !ok || r.until != "" {
			return Rule{}, false
		}
		r.count = n
	}
	anchor, hasAnchor := parseDate(due)
	var am, ad int
	if hasAnchor {
		_, am, ad = civilFromDays(anchor)
	}
	byday, hasDay := p["BYDAY"]
	monthday, hasMonthDay := p["BYMONTHDAY"]
	setpos, hasSetpos := p["BYSETPOS"]
	bymonth, hasMonth := p["BYMONTH"]
	for k := range p {
		switch k {
		case "FREQ", "INTERVAL", "UNTIL", "COUNT", "BYDAY", "BYMONTHDAY", "BYSETPOS", "BYMONTH":
		default:
			return Rule{}, false
		}
	}
	plain := func(u unit) (Rule, bool) {
		r.kind, r.interval, r.unit = kInterval, interval, u
		return r, true
	}
	switch p["FREQ"] {
	case "DAILY":
		if hasDay || hasMonthDay || hasSetpos || hasMonth {
			return Rule{}, false
		}
		return plain(uDay)
	case "WEEKLY":
		if hasMonthDay || hasSetpos || hasMonth {
			return Rule{}, false
		}
		if !hasDay {
			return plain(uWeek)
		}
		mask, ok := parseDayMask(byday)
		if !ok || mask == 0 {
			return Rule{}, false
		}
		if interval > 1 {
			// A single weekday the due date falls on is the plain interval, which a
			// 1.0 client reads (recurrence-1-0-compatible).
			r.kind, r.days, r.interval = kWeekdays, mask, interval
			return r.Compatible(due), true
		}
		if mask == 0b00111110 {
			r.kind, r.days = kWeekday, mask
		} else {
			r.kind, r.days = kWeekdays, mask
		}
		return r, true
	case "MONTHLY":
		if hasMonth {
			return Rule{}, false
		}
		switch {
		case !hasDay && !hasMonthDay && !hasSetpos:
			return plain(uMonth)
		case hasMonthDay && !hasDay && !hasSetpos && strings.Contains(monthday, ","):
			return r.withMonthDays(monthday, interval)
		case hasMonthDay && !hasDay && !hasSetpos:
			n, err := strconv.Atoi(monthday)
			if err != nil {
				return Rule{}, false
			}
			if interval > 1 {
				if hasAnchor && n == ad {
					return plain(uMonth)
				}
				if n == -1 {
					r.kind, r.interval = kLastDay, interval
					return r, true
				}
				return Rule{}, false
			}
			switch {
			case n == -1:
				r.kind = kLastDay
			case n >= 1 && n <= 31:
				r.kind, r.monthDays = kMonthDay, 1<<n
			default:
				return Rule{}, false
			}
			return r, true
		case hasDay && !hasMonthDay:
			return r.monthlyWeekday(byday, setpos, hasSetpos, interval)
		}
		return Rule{}, false
	case "YEARLY":
		if hasDay && hasMonth && !hasSetpos && !hasMonthDay && interval == 1 {
			return r.weekdayOfMonth(byday, bymonth)
		}
		if hasDay || hasSetpos {
			return Rule{}, false
		}
		// BYMONTH / BYMONTHDAY may only restate the anchor date.
		if hasMonth && (!hasAnchor || bymonth != strconv.Itoa(am)) {
			return Rule{}, false
		}
		if hasMonthDay && (!hasAnchor || monthday != strconv.Itoa(ad)) {
			return Rule{}, false
		}
		return plain(uYear)
	}
	return Rule{}, false
}

// monthlyWeekday reads a MONTHLY BYDAY (with BYSETPOS for the nth weekday)
// into r: the <ordinal> weekday or <ordinal> <weekday>, every interval months.
func (r Rule) monthlyWeekday(byday, setpos string, hasSetpos bool, interval int) (Rule, bool) {
	if interval > 1 {
		r.interval = interval // every N months on the … (month-interval-weekdays D3)
	}
	if hasSetpos {
		pos, err := strconv.Atoi(strings.TrimPrefix(setpos, "+"))
		if err != nil || !(pos == -1 || pos >= 1 && pos <= 4) || byday != "FR,MO,TH,TU,WE" {
			return Rule{}, false
		}
		r.kind, r.ordinal = kWorkday, pos
		return r, true
	}
	if strings.Contains(byday, ",") {
		return Rule{}, false
	}
	ordText, day := byday[:max(0, len(byday)-2)], byday[max(0, len(byday)-2):]
	wd := dayIndex(day)
	ord, err := strconv.Atoi(strings.TrimPrefix(ordText, "+"))
	if wd == 0 || err != nil || !(ord == -1 || ord >= 1 && ord <= 4) {
		return Rule{}, false
	}
	r.kind, r.ordinal, r.weekday = kNthWeekday, ord, wd
	return r, true
}

// withMonthDays reads a BYMONTHDAY list of several days (month-days-list D3),
// each 1 to 31, every month.
func (r Rule) withMonthDays(list string, interval int) (Rule, bool) {
	if interval > 1 {
		return Rule{}, false
	}
	var mask uint32
	for v := range strings.SplitSeq(list, ",") {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > 31 {
			return Rule{}, false
		}
		mask |= 1 << n
	}
	r.kind, r.monthDays = kMonthDay, mask
	return r, true
}

func dayIndex(s string) int {
	for i, d := range rruleDays {
		if i > 0 && d == s {
			return i
		}
	}
	return 0
}

func parseDayMask(s string) (uint8, bool) {
	var mask uint8
	for d := range strings.SplitSeq(s, ",") {
		wd := dayIndex(d)
		if wd == 0 {
			return 0, false
		}
		mask |= 1 << wd
	}
	return mask, true
}

// weekdayOfMonth reads BYDAY=-1SU with BYMONTH=3 into r as `every last sunday
// of march` (yearly-weekday-of-month D2); one weekday and one month only.
func (r Rule) weekdayOfMonth(byday, bymonth string) (Rule, bool) {
	if strings.Contains(byday, ",") || strings.Contains(bymonth, ",") {
		return Rule{}, false
	}
	mo, merr := strconv.Atoi(bymonth)
	ordText, day := byday[:max(0, len(byday)-2)], byday[max(0, len(byday)-2):]
	wd := dayIndex(day)
	ord, err := strconv.Atoi(strings.TrimPrefix(ordText, "+"))
	if merr != nil || mo < 1 || mo > 12 || wd == 0 || err != nil || !(ord == -1 || ord >= 1 && ord <= 4) {
		return Rule{}, false
	}
	r.kind, r.ordinal, r.weekday, r.month = kNthWeekday, ord, wd, mo
	return r, true
}
