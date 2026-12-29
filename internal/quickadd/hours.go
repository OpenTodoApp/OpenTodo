package quickadd

import (
	"regexp"
	"strconv"
)

var minRE = regexp.MustCompile(`^[0-5]\d$`)

// spacedHourAt reads "14 h 30" or "14 h" after an "at" word: "14h30" written with
// spaces, as French typography has it. Without the "at" word it may be a duration
// ("Courir 1 h 30").
func spacedHourAt(tokens []token, j int) (string, int, bool) {
	hour, suffix, minute := tok(tokens, j), tok(tokens, j+1), tok(tokens, j+2)
	if hour == nil || suffix == nil || suffix.norm != "h" || !hRE.MatchString(hour.norm) {
		return "", 0, false
	}
	h, _ := strconv.Atoi(hour.norm)
	if h > 23 {
		return "", 0, false
	}
	if minute == nil || !minRE.MatchString(minute.norm) {
		return clock(h, 0), 2, true
	}
	mins, _ := strconv.Atoi(minute.norm)
	return clock(h, mins), 3, true
}
