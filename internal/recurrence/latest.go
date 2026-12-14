package recurrence

// Latest is the last occurrence of a calendar rule strictly after due and on or
// before target, bounded by until, or ok=false when there is none (OpenSpec
// change missed-occurrence-reminders, design D2). Unlike Next it never catches
// up: it finds the occurrence days a series passed while it stayed open, so a
// relative reminder fires again on each of them. Interval rules count from due,
// so month ends do not drift; completion-relative rules have no such days.
// Pinned to web/src/lib/recurrence.ts latestOccurrence by the "latest" vectors.
func (r Rule) Latest(due, target string) (string, bool) {
	d, ok1 := parseDate(due)
	t, ok2 := parseDate(target)
	if !ok1 || !ok2 || r.afterCompletion {
		return "", false
	}
	if r.until != "" {
		if u, ok := parseDate(r.until); ok && u < t {
			t = u
		}
	}
	if t <= d {
		return "", false
	}
	if r.kind == kInterval {
		var k int
		switch r.unit {
		case uDay, uWeek:
			size := r.interval
			if r.unit == uWeek {
				size *= 7
			}
			k = (t - d) / size
		default:
			yd, md, _ := civilFromDays(d)
			yt, mt, _ := civilFromDays(t)
			per := r.interval
			if r.unit == uYear {
				per *= 12
			}
			k = ((yt*12+mt)-(yd*12+md))/per + 1
			for k >= 1 && r.step(d, k) > t {
				k--
			}
		}
		if k < 1 {
			return "", false
		}
		return formatDate(r.step(d, k)), true
	}
	phased := (r.kind == kWeekdays || r.kind == kWeekday) && r.interval > 1
	look := 32
	switch {
	case phased:
		look = 7*r.interval + 7
	case r.kind == kWeekday || r.kind == kWeekdays:
		look = 8
	case r.monthPhased():
		look = 31*r.interval + 31
	case r.kind == kNthWeekday && r.month > 0:
		look = 370
	}
	z := max(d, t-look)
	next := func(x int) int {
		if phased {
			return r.inPhaseAfter(d, x)
		}
		if r.monthPhased() {
			return r.monthInPhaseAfter(d, x)
		}
		return r.firstAfter(x)
	}
	last := -1
	for c := next(z); c <= t; c = next(c) {
		last = c
	}
	if last < 0 {
		return "", false
	}
	return formatDate(last), true
}
