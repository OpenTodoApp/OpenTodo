package importer

import (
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
)

// todoistYearly reads a yearly rule on a fixed day ("every August 1", "every 2nd
// August", "every year on 1 September", FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=1) and
// returns its month and day.
func todoistYearly(low string) (month, day int, ok bool) {
	if rruleYearly.MatchString(low) {
		parts := map[string]string{}
		for _, p := range strings.Split(strings.TrimPrefix(low, "rrule:"), ";") {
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
