package importer

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Todoist's English rule phrases that the recurrence grammar words differently
// (GitHub issue #3738): "every 2 fridays", "every 1st day", "every day at 11:00
// am ending Dec 29 2026", and yearly rules on a fixed date ("every August 1",
// "every year on 1 September", FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=1), which the
// grammar writes as "every year" from a due date on that day.

var (
	everyNWeekdays = regexp.MustCompile(`^every (\d+) (monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b(.*)$`)
	everyNthDay    = regexp.MustCompile(`^every (\d{1,2}(?:st|nd|rd|th)) day\b(.*)$`)
	endingDate     = regexp.MustCompile(`^(.*?) (?:ending|until) (.+)$`)
	atClock        = regexp.MustCompile(`\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?$`)
	yearlyMonthDay = regexp.MustCompile(`^every (?:year (?:on )?)?([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?(?:\s+at\s+.*)?$`)
	yearlyDayMonth = regexp.MustCompile(`^every (?:year (?:on )?)?(\d{1,2})(?:st|nd|rd|th)? (?:of )?([a-z]+)\.?(?:\s+at\s+.*)?$`)
	rruleYearly    = regexp.MustCompile(`^(?:rrule:)?freq=yearly(?:;[a-z]+=[^;]*)*$`)
	// The rest of #3738: the time of a rule, its start, Todoist's "every!" and a monthly day with an interval.
	ruleClock      = regexp.MustCompile(`(?:^|\s)at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s|$)`)
	ruleStart      = regexp.MustCompile(`^(.*?) (?:starting|starting on|from) (.+?)((?: (?:ending|until) .+)?)$`)
	yearIn         = regexp.MustCompile(`\b\d{4}\b`)
	everyNMonthsOn = regexp.MustCompile(`^every (?:(\d+) )?months? on the (\d{1,2})(?:st|nd|rd|th)?$`)
)

// todoistYearly reads a yearly rule on a fixed day ("every August 1", "every 2nd
// August", "every year on 1 September", FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=1) and
// returns its month and day.
func todoistYearly(low string) (month, day int, ok bool) {
	if rruleYearly.MatchString(low) {
		parts := map[string]string{}
		for p := range strings.SplitSeq(strings.TrimPrefix(low, "rrule:"), ";") {
			if k, v, found := strings.Cut(p, "="); found {
				parts[k] = v
			}
		}
		if (parts["interval"] != "" && parts["interval"] != "1") || parts["bymonth"] == "" || parts["bymonthday"] == "" {
			return 0, 0, false
		}
		m, err1 := strconv.Atoi(parts["bymonth"])
		d, err2 := strconv.Atoi(parts["bymonthday"])
		return m, d, err1 == nil && err2 == nil && validMonthDay(m, d)
	}
	en := nlpVocabs["en"]
	if m := yearlyMonthDay.FindStringSubmatch(low); m != nil {
		if mon, found := en.month(m[1]); found {
			d, _ := strconv.Atoi(m[2])
			return mon, d, validMonthDay(mon, d)
		}
	}
	if m := yearlyDayMonth.FindStringSubmatch(low); m != nil {
		if mon, found := en.month(m[2]); found {
			d, _ := strconv.Atoi(m[1])
			return mon, d, validMonthDay(mon, d)
		}
	}
	return 0, 0, false
}

func validMonthDay(m, d int) bool {
	if m < 1 || m > 12 || d < 1 {
		return false
	}
	// A leap year holds every day a month can have.
	return time.Date(2028, time.Month(m), d, 0, 0, 0, 0, time.UTC).Day() == d
}

// nextMonthDay is the first date on or after ref that falls on month/day.
func nextMonthDay(month, day int, ref time.Time) string {
	for y := ref.Year(); y < ref.Year()+9; y++ {
		t := time.Date(y, time.Month(month), day, 0, 0, 0, 0, time.UTC)
		if t.Day() != day {
			continue // 29 February in a common year
		}
		if !t.Before(time.Date(ref.Year(), ref.Month(), ref.Day(), 0, 0, 0, 0, time.UTC)) {
			return t.Format("2006-01-02")
		}
	}
	return ""
}

// todoistEnglishRule rewrites a Todoist English rule into the grammar's words,
// or returns it unchanged. An "ending"/"until" date in Todoist's own form (Dec
// 29 2026) becomes an ISO date, and the time before it is dropped as the rule
// keeps no time.
func todoistEnglishRule(low string, ref time.Time) string {
	if m := everyNWeekdays.FindStringSubmatch(low); m != nil {
		low = "every " + m[1] + " weeks on " + m[2] + m[3]
	}
	if m := everyNthDay.FindStringSubmatch(low); m != nil {
		low = "every " + m[1] + m[2]
	}
	if m := endingDate.FindStringSubmatch(low); m != nil {
		end := m[2]
		if !numericISO.MatchString(end) {
			if d, ok := nlpVocabs["en"].date(end, ref); ok {
				end = d.Date
			}
		}
		if numericISO.MatchString(end) {
			low = atClock.ReplaceAllString(m[1], "") + " until " + end[:10]
		}
	}
	return low
}

// todoistEnglishParts takes out of an English Todoist rule what the grammar keeps
// elsewhere (GitHub issue #3738): its time ("at 11:30am"), its start ("starting
// Jan 5"), "every!" (from completion) and a monthly day with an interval ("every 3
// months on the 15th", which the grammar writes as "every 3 months" from a due date
// on that day). It returns the rule left, the due it gives (nil, or only a date or a
// time) and whether it counts from completion.
func todoistEnglishParts(low string, ref time.Time) (string, *Due, bool) {
	var due Due
	fromDone := false
	if strings.HasPrefix(low, "every! ") {
		low, fromDone = "every "+strings.TrimPrefix(low, "every! "), true
	}
	if m := ruleClock.FindStringSubmatchIndex(low); m != nil {
		h, _ := strconv.Atoi(low[m[2]:m[3]])
		mins := 0
		if m[4] >= 0 {
			mins, _ = strconv.Atoi(low[m[4]:m[5]])
		}
		if m[6] >= 0 {
			switch ampm := low[m[6]:m[7]]; {
			case ampm == "pm" && h < 12:
				h += 12
			case ampm == "am" && h == 12:
				h = 0
			}
		}
		if h < 24 && mins < 60 {
			due.Time = fmt.Sprintf("%02d:%02d", h, mins)
			low = strings.TrimSpace(low[:m[0]] + " " + low[m[1]:])
		}
	}
	if m := ruleStart.FindStringSubmatch(low); m != nil {
		start := m[2]
		if d, ok := nlpVocabs["en"].date(start, ref); ok {
			start = d.Date
			// A start without a year is the next such day, not one already past.
			if !yearIn.MatchString(m[2]) && start < ref.Format("2006-01-02") {
				if t, err := time.Parse("2006-01-02", start); err == nil {
					start = t.AddDate(1, 0, 0).Format("2006-01-02")
				}
			}
		}
		if numericISO.MatchString(start) {
			due.Date, low = start[:10], m[1]+m[3]
		}
	}
	if m := everyNMonthsOn.FindStringSubmatch(low); m != nil {
		n := 1
		if m[1] != "" {
			n, _ = strconv.Atoi(m[1])
		}
		d, _ := strconv.Atoi(m[2])
		if d >= 1 && d <= 31 {
			if n == 1 {
				low = "every " + strconv.Itoa(d) + ordinal(d)
			} else if due.Date == "" {
				low, due.Date = "every "+m[1]+" months", nextDayOfMonth(d, ref)
			}
		}
	}
	if due.Date == "" && due.Time == "" {
		return low, nil, fromDone
	}
	return low, &due, fromDone
}

// nextDayOfMonth is the first date on or after ref that falls on day d of a month.
func nextDayOfMonth(d int, ref time.Time) string {
	for i := 0; i < 12; i++ {
		t := time.Date(ref.Year(), ref.Month()+time.Month(i), d, 0, 0, 0, 0, time.UTC)
		if t.Day() == d && !t.Before(time.Date(ref.Year(), ref.Month(), ref.Day(), 0, 0, 0, 0, time.UTC)) {
			return t.Format("2006-01-02")
		}
	}
	return ""
}
