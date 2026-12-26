package quickadd

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	"github.com/OpenTodoApp/opentodo/internal/sector"
)

// dateCtx mirrors DateContext in web/src/lib/nlp/dates.ts.
type dateCtx struct {
	today         string
	now           string
	vocabs        []*Vocab
	dayMonthOrder string
	weekStart     int
	// dashRanges marks a quick-add line, where "3-4 tomatoes" is a quantity range
	// (dash-ranges D1); off for a phrase that only takes a date (ParseReminder).
	dashRanges bool
}

type dateMatch struct {
	date     string
	from, to int
	// bare marks a month name alone ("September"): a later complete date
	// phrase replaces it (quick-add-month-and-every-other D1).
	bare bool
}

type timeMatch struct {
	time string
	date string
	// minutes is the length of a time range ("15:00-16:30"), which becomes
	// the estimate (quick-add-time-ranges D1).
	minutes  int
	from, to int
}

// ---- calendar helpers (UTC day arithmetic, like the JS Date overflow rules) ----

func toISO(y, m, d int) string {
	return time.Date(y, time.Month(m), d, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
}

func fromISO(iso string) (int, int, int) {
	t, _ := time.Parse("2006-01-02", iso)
	return t.Year(), int(t.Month()), t.Day()
}

func addDays(iso string, n int) string {
	y, m, d := fromISO(iso)
	return toISO(y, m, d+n)
}

func daysInMonth(y, m int) int {
	return time.Date(y, time.Month(m)+1, 0, 0, 0, 0, 0, time.UTC).Day()
}

func isValidDate(y, m, d int) bool { return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m) }

func addMonths(iso string, n int) string {
	y, m, d := fromISO(iso)
	total := y*12 + (m - 1) + n
	ny, nm := total/12, total%12+1
	return toISO(ny, nm, min(d, daysInMonth(ny, nm)))
}

func jsDay(iso string) int { // 0 = Sunday
	t, _ := time.Parse("2006-01-02", iso)
	return int(t.Weekday())
}

func weekdayIndex(iso string) int { return (jsDay(iso) + 6) % 7 } // 0 = Monday

func nextWeekday(today string, wd int) string {
	delta := (wd - weekdayIndex(today) + 7) % 7
	if delta == 0 {
		delta = 7
	}
	return addDays(today, delta)
}

func daysIntoWeek(iso string, weekStart int) int { return (jsDay(iso) - weekStart + 7) % 7 }

func nextNextWeekday(today string, wd, weekStart int) string {
	bare := nextWeekday(today, wd)
	lastDay := addDays(today, 6-daysIntoWeek(today, weekStart))
	if bare <= lastDay {
		return addDays(bare, 7)
	}
	return bare
}

func startOfNextWeek(today string, weekStart int) string {
	return addDays(today, 7-daysIntoWeek(today, weekStart))
}

func startOfNextMonth(today string) string {
	y, m, _ := fromISO(today)
	return toISO(y, m+1, 1)
}

func nextOccurrence(today string, month, day int) string {
	y, _, _ := fromISO(today)
	for year := y; year <= y+8; year++ {
		if !isValidDate(year, month, day) {
			continue
		}
		if iso := toISO(year, month, day); iso >= today {
			return iso
		}
	}
	return ""
}

func clock(h, m int) string { return fmt.Sprintf("%02d:%02d", h, m) }

// ---- phrase matching ----

func wordMatches(tokens []token, i int, word string) bool {
	if i >= len(tokens) || tokens[i].quoted {
		return false
	}
	n := tokens[i].norm
	if n == word {
		return true
	}
	return !strings.HasSuffix(word, ".") && strings.HasSuffix(n, ".") && n[:len(n)-1] == word
}

// phraseAt is the number of tokens at i consumed by the longest phrase of list.
func phraseAt(tokens []token, i int, list []string) int {
	best := 0
	for _, p := range list {
		words := strings.Fields(p)
		if len(words) <= best || len(words) == 0 {
			continue
		}
		ok := true
		for k, w := range words {
			if !wordMatches(tokens, i+k, w) {
				ok = false
				break
			}
		}
		if ok {
			best = len(words)
		}
	}
	return best
}

// lookupAt finds the longest key of m at i.
func lookupAt[T any](tokens []token, i int, m map[string]T) (int, T, bool) {
	var best T
	n := 0
	for phrase, v := range m {
		if k := phraseAt(tokens, i, []string{phrase}); k > n {
			n, best = k, v
		}
	}
	return n, best, n > 0
}

func weekdayAt(tokens []token, i int, v *Vocab) int {
	for wd := range 7 {
		if phraseAt(tokens, i, v.Weekdays[wd]) > 0 {
			if guardedAt(tokens, i, v) {
				return -1
			}
			return wd
		}
	}
	return -1
}

var clockNumRE = regexp.MustCompile(`^\d{1,2}([:.]\d{2})?$`)

// guardedAt reports a guarded weekday abbreviation (Dutch "ma", "zo",
// more-languages D3) without a date context: it is a weekday only after a
// before, every, next or this word, as the next weekday of a list, or before a
// day and month ("ma 3 mrt"), a numeric date or a time ("ma om 9 uur"), so
// "Bel ma" stays a title.
func guardedAt(tokens []token, i int, v *Vocab) bool {
	if len(v.GuardedAbbreviations) == 0 || phraseAt(tokens, i, v.GuardedAbbreviations) == 0 {
		return false
	}
	lead := append(append(append(append([]string{}, v.Before...), v.Every...), v.NextBefore...), v.ThisBefore...)
	if i > 0 && phraseAt(tokens, i-1, lead) == 1 {
		return false
	}
	if i > 0 && strings.HasSuffix(tokens[i-1].text, ",") && weekdayAt(tokens, i-1, v) >= 0 {
		return false
	}
	if i > 1 && phraseAt(tokens, i-1, v.AndWords) == 1 && weekdayAt(tokens, i-2, v) >= 0 {
		return false
	}
	next := tok(tokens, i+1)
	if next == nil || strings.HasSuffix(tokens[i].text, ",") || strings.HasSuffix(tokens[i].text, ";") {
		return true
	}
	if dayNumber(next) > 0 && monthAt(tokens, i+2, v, true) > 0 {
		return false
	}
	if m := numericRE.FindStringSubmatch(next.norm); m != nil && (m[4] == "" || m[4] == m[2]) {
		return false
	}
	if hmRE.MatchString(next.norm) {
		return false
	}
	at := phraseAt(tokens, i+1, v.AtWords)
	if at == 0 {
		return true
	}
	k := i + 1 + at
	k += phraseAt(tokens, k, v.HalfWords)
	t := tok(tokens, k)
	return t == nil || !clockNumRE.MatchString(t.norm)
}

func monthAt(tokens []token, i int, v *Vocab, allowAbbr bool) int {
	for m := range 12 {
		if phraseAt(tokens, i, v.Months[m].Names) > 0 {
			return m + 1
		}
		if allowAbbr && phraseAt(tokens, i, v.Months[m].Abbr) > 0 {
			return m + 1
		}
	}
	return 0
}

var (
	dayRE        = regexp.MustCompile(`^(\d{1,2})(?:st|nd|rd|th|er|o|a|º|°|ª|\.)?$`)
	ordinalDayRE = regexp.MustCompile(`^(\d{1,2})(?:st|nd|rd|th|er|re|eme|e|de|ste|o|a|º|°|ª|\.|-(?:го|его|ьего|е|ое|ье)|'(?:s?[iıu](?:nd[ae])?))$`)
	yearRE       = regexp.MustCompile(`^(\d{4})$`)
	numRE        = regexp.MustCompile(`^\d{1,3}$`)
)

func tok(tokens []token, i int) *token {
	if i < 0 || i >= len(tokens) || tokens[i].quoted {
		return nil
	}
	return &tokens[i]
}

func dayNumber(t *token) int {
	if t == nil {
		return 0
	}
	m := dayRE.FindStringSubmatch(t.norm)
	if m == nil {
		return 0
	}
	d, _ := strconv.Atoi(m[1])
	if d >= 1 && d <= 31 {
		return d
	}
	return 0
}

// dayOrdinal reads a day number (1–31) with an explicit ordinal or locative day
// suffix ("15th", "15e", "15de", "15.", "15-го", "15'inde").
func dayOrdinal(t *token) int {
	if t == nil {
		return 0
	}
	m := ordinalDayRE.FindStringSubmatch(t.norm)
	if m == nil {
		return 0
	}
	d, _ := strconv.Atoi(m[1])
	if d >= 1 && d <= 31 {
		return d
	}
	return 0
}

func yearAt(t *token) int {
	if t == nil {
		return 0
	}
	if m := yearRE.FindStringSubmatch(t.norm); m != nil {
		y, _ := strconv.Atoi(m[1])
		return y
	}
	return 0
}

func countAt(tokens []token, i int, v *Vocab) (n, count int, ok bool) {
	t := tok(tokens, i)
	if t == nil {
		return 0, 0, false
	}
	if numRE.MatchString(t.norm) {
		c, _ := strconv.Atoi(t.norm)
		return 1, c, true
	}
	if n, c, ok := lookupAt(tokens, i, v.CountWords); ok && c > 0 {
		return n, c, true
	}
	if one := phraseAt(tokens, i, v.OneWords); one > 0 {
		return one, 1, true
	}
	if c, found := v.CountWords[t.norm]; found && !t.quoted {
		return 1, c, true
	}
	return 0, 0, false
}

// relativeCountAt accepts an omitted one after a relative-date prefix.
func relativeCountAt(tokens []token, i int, v *Vocab) (n, count int, ok bool) {
	if n, count, ok = countAt(tokens, i, v); ok {
		return
	}
	if phraseAt(tokens, i, v.ImplicitOneUnits) > 0 {
		return 0, 1, true
	}
	return 0, 0, false
}

func unitAt(tokens []token, i int, v *Vocab) (int, string) {
	for _, u := range []struct {
		name  string
		words []string
	}{{"hour", v.Units.Hour}, {"day", v.Units.Day}, {"week", v.Units.Week}, {"month", v.Units.Month}} {
		if n := phraseAt(tokens, i, u.words); n > 0 {
			return n, u.name
		}
	}
	return 0, ""
}

// ---- dates ----

func wordsAt(tokens []token, i int, ctx *dateCtx, pick func(*Vocab) []string) int {
	if tok(tokens, i) == nil {
		return 0
	}
	best := 0
	for _, v := range ctx.vocabs {
		best = max(best, phraseAt(tokens, i, pick(v)))
	}
	return best
}

// sectorPhraseAt is the longest time sector phrase at token i in any active
// language and the sector word it means (time-sectors D8), or 0.
func sectorPhraseAt(tokens []token, i int, ctx *dateCtx) (int, string) {
	if tok(tokens, i) == nil {
		return 0, ""
	}
	best, word := 0, ""
	for _, v := range ctx.vocabs {
		for _, w := range sector.Words {
			if n := phraseAt(tokens, i, v.SectorPhrases[w]); n > best {
				best, word = n, w
			}
		}
	}
	return best, word
}

func matchDeadlineAt(tokens []token, i int, ctx *dateCtx) *dateMatch {
	if tok(tokens, i) == nil {
		return nil
	}
	var best *dateMatch
	for _, v := range ctx.vocabs {
		for _, by := range []bool{false, true} {
			list := v.DeadlineWords
			if by {
				list = v.ByWords
			}
			n := phraseAt(tokens, i, list)
			if n == 0 {
				continue
			}
			dm := matchDateAt(tokens, i+n, ctx)
			// "by friday 5pm" has a time a deadline cannot hold: it stays a due date.
			if dm == nil || (by && matchTimeAt(tokens, dm.to, ctx) != nil) {
				continue
			}
			if best == nil || dm.to > best.to {
				best = &dateMatch{date: dm.date, from: i, to: dm.to}
			}
		}
	}
	return best
}

// startMatch is a start phrase: the day it names and the time after it, if any.
type startMatch struct {
	date, time string
	from, to   int
}

// matchStartAt is a start word directly followed by a date phrase and an
// optional time ("start friday 9am"), or by a time alone, which starts today
// ("start at 9am") (quick-add-start D1).
func matchStartAt(tokens []token, i int, ctx *dateCtx) *startMatch {
	if tok(tokens, i) == nil {
		return nil
	}
	var best *startMatch
	for _, v := range ctx.vocabs {
		n := phraseAt(tokens, i, v.StartOnWords)
		if n == 0 {
			continue
		}
		var m *startMatch
		if dm := matchDateAt(tokens, i+n, ctx); dm != nil {
			m = &startMatch{date: dm.date, from: i, to: dm.to}
			if tm := matchTimeAt(tokens, dm.to, ctx); tm != nil {
				m.time, m.to = tm.time, tm.to
			}
		} else if tm := matchTimeAt(tokens, i+n, ctx); tm != nil {
			m = &startMatch{date: tm.date, time: tm.time, from: i, to: tm.to}
			if m.date == "" {
				m.date = ctx.today
			}
		}
		if m != nil && (best == nil || m.to > best.to) {
			best = m
		}
	}
	return best
}

// matchByTimeAt is a "by" word followed by a time ("by 5pm"): a due time, the
// word removed with it (quick-add-by-deadline D2).
func matchByTimeAt(tokens []token, i int, ctx *dateCtx) *timeMatch {
	if tok(tokens, i) == nil {
		return nil
	}
	var best *timeMatch
	for _, v := range ctx.vocabs {
		n := phraseAt(tokens, i, v.ByWords)
		if n == 0 {
			continue
		}
		if tm := matchTimeAt(tokens, i+n, ctx); tm != nil && (best == nil || tm.to > best.to) {
			best = &timeMatch{time: tm.time, date: tm.date, from: i, to: tm.to}
		}
	}
	return best
}

func matchDateAt(tokens []token, i int, ctx *dateCtx) *dateMatch {
	if tok(tokens, i) == nil {
		return nil
	}
	var best *dateMatch
	consider := func(m *dateMatch) {
		if m != nil && (best == nil || m.to > best.to) {
			best = m
		}
	}
	for _, v := range ctx.vocabs {
		if n, d, ok := lookupAt(tokens, i, v.DayWords); ok {
			consider(&dateMatch{date: addDays(ctx.today, d), from: i, to: i + n})
		}
		pre := phraseAt(tokens, i, v.Before)
		starts := []int{i}
		if pre > 0 {
			starts = []int{i + pre, i}
		}
		for _, j := range starts {
			wrap := func(date string, n int, ok bool) *dateMatch {
				if !ok {
					return nil
				}
				return &dateMatch{date: date, from: i, to: j + n}
			}
			wdDate, wdN, wdOK := weekdayPhraseAt(tokens, j, v, ctx)
			consider(wrap(wdDate, wdN, wdOK))
			// A weekday alone before a full date names that date ("ma 1 mrt", "Monday, March 3").
			if wdOK && wdN == 1 {
				if date, n, ok := fullDateAt(tokens, j+1, v, ctx); ok {
					consider(wrap(date, 1+n, true))
				}
			}
			consider(wrap(ordinalWeekdayAt(tokens, j, v, ctx)))
			consider(wrap(nextPeriodAt(tokens, j, v, ctx)))
			consider(wrap(inPeriodAt(tokens, j, v, ctx)))
			// A month name alone is a weak date, and none at all right after
			// "from", "since", "of", "for" ("invoices from September", D2).
			if md := wrap(monthDayAt(tokens, j, v, ctx)); md != nil {
				if md.to-j > 1 {
					consider(md)
				} else if j != i || !monthTextBefore(tokens, i, ctx) {
					md.bare = true
					consider(md)
				}
			}
			consider(wrap(numericDateAt(tokens, j, ctx)))
		}
	}
	return best
}

func weekdayPhraseAt(tokens []token, j int, v *Vocab, ctx *dateCtx) (string, int, bool) {
	k := j
	qualifier := ""
	if nb := phraseAt(tokens, k, v.NextBefore); nb > 0 {
		qualifier, k = "next", k+nb
	} else if tb := phraseAt(tokens, k, v.ThisBefore); tb > 0 {
		qualifier, k = "this", k+tb
	}
	wd := weekdayAt(tokens, k, v)
	if wd < 0 {
		return "", 0, false
	}
	k++
	if qualifier == "" {
		if na := phraseAt(tokens, k, v.NextAfter); na > 0 {
			qualifier, k = "next", k+na
		}
	}
	if qualifier == "next" {
		return nextNextWeekday(ctx.today, wd, ctx.weekStart), k - j, true
	}
	return nextWeekday(ctx.today, wd), k - j, true
}

// ---- ordinal weekdays (quick-add-nth-weekday D1, D3) ----

// ordinalRE is a number from 1 to 4 with an ordinal suffix: dayRE's suffixes plus
// the French e, ème and re. Used only before a weekday; a bare number is a count.
var ordinalRE = regexp.MustCompile(`^([1-4])(?:st|nd|rd|th|er|re|eme|e|de|ste|o|a|º|°|ª|\.)$`)

// weekdayOrdinalAt reads an ordinal directly before a weekday at i: an ordinal
// word, a word of OrdinalsBeforeWeekday (Portuguese "segunda"), or a suffixed
// number from 1 to 4, never when a list separator follows it. It returns the
// tokens consumed (the weekday excluded) and the value (1–4, or -1 for last).
func weekdayOrdinalAt(tokens []token, i int, v *Vocab, isWeekday func(int) bool) (int, int, bool) {
	t := tok(tokens, i)
	if t == nil {
		return 0, 0, false
	}
	direct := func(n int) bool {
		text := tokens[i+n-1].text
		return !strings.HasSuffix(text, ",") && !strings.HasSuffix(text, ";") && isWeekday(i+n)
	}
	if m := ordinalRE.FindStringSubmatch(t.norm); m != nil {
		val, _ := strconv.Atoi(m[1])
		return 1, val, direct(1)
	}
	if n, val, ok := lookupAt(tokens, i, v.Ordinals); ok && direct(n) {
		return n, val, true
	}
	if n, val, ok := lookupAt(tokens, i, v.OrdinalsBeforeWeekday); ok && direct(n) {
		return n, val, true
	}
	return 0, 0, false
}

// ordinalOutOfRangeAt is a suffixed number above four directly before a weekday
// ("5th Friday"): no fifth weekday is offered, so the parser keeps both tokens
// literal as a unit. It returns the token count, or 0.
func ordinalOutOfRangeAt(tokens []token, i int, ctx *dateCtx) int {
	t := tok(tokens, i)
	if t == nil || dayOrdinal(t) <= 4 || strings.HasSuffix(t.text, ",") || strings.HasSuffix(t.text, ";") {
		return 0
	}
	for _, v := range ctx.vocabs {
		if weekdayAt(tokens, i+1, v) >= 0 {
			return 2
		}
	}
	return 0
}

// ofMonthAt is the length of an "of the month" phrase at k in any active language.
func ofMonthAt(tokens []token, k int, ctx *dateCtx) int {
	n := 0
	for _, w := range ctx.vocabs {
		n = max(n, phraseAt(tokens, k, w.OfMonthWords))
	}
	return n
}

// ordinalWeekdayAt reads [article] ordinal weekday [of MONTH [YEAR] | of the
// month]: that weekday of this month, or of the next once it has passed; with a
// month, this year or the next; with a year, that year only.
func ordinalWeekdayAt(tokens []token, j int, v *Vocab, ctx *dateCtx) (string, int, bool) {
	k := j + phraseAt(tokens, j, v.OrdinalArticles)
	on, ord, ok := weekdayOrdinalAt(tokens, k, v, func(w int) bool { return weekdayAt(tokens, w, v) >= 0 })
	if !ok {
		return "", 0, false
	}
	k += on
	wd := weekdayAt(tokens, k, v) + 1
	k++
	ty, tm, _ := fromISO(ctx.today)
	of := phraseAt(tokens, k, v.OrdinalOf)
	month := 0
	if of > 0 {
		month = monthAt(tokens, k+of, v, true)
	}
	if month > 0 {
		k += of + 1
		if y := yearAt(tok(tokens, k)); y > 0 {
			return recurrence.NthWeekdayDate(y, month, ord, wd), k + 1 - j, true
		}
		date := recurrence.NthWeekdayDate(ty, month, ord, wd)
		if date < ctx.today {
			date = recurrence.NthWeekdayDate(ty+1, month, ord, wd)
		}
		return date, k - j, true
	}
	k += ofMonthAt(tokens, k, ctx)
	date := recurrence.NthWeekdayDate(ty, tm, ord, wd)
	if date < ctx.today {
		if tm == 12 {
			date = recurrence.NthWeekdayDate(ty+1, 1, ord, wd)
		} else {
			date = recurrence.NthWeekdayDate(ty, tm+1, ord, wd)
		}
	}
	return date, k - j, true
}

func nextPeriodAt(tokens []token, j int, v *Vocab, ctx *dateCtx) (string, int, bool) {
	k := j
	nb := phraseAt(tokens, k, v.NextBefore)
	k += nb
	un, unit := unitAt(tokens, k, v)
	if un == 0 || (unit != "week" && unit != "month") {
		return "", 0, false
	}
	k += un
	if nb == 0 {
		na := phraseAt(tokens, k, v.NextAfter)
		if na == 0 {
			return "", 0, false
		}
		k += na
	}
	if unit == "week" {
		return startOfNextWeek(ctx.today, ctx.weekStart), k - j, true
	}
	return startOfNextMonth(ctx.today), k - j, true
}

func inPeriodAt(tokens []token, j int, v *Vocab, ctx *dateCtx) (string, int, bool) {
	inN := phraseAt(tokens, j, v.InWords)
	if inN == 0 {
		return "", 0, false
	}
	cn, count, ok := relativeCountAt(tokens, j+inN, v)
	if !ok {
		return "", 0, false
	}
	un, unit := unitAt(tokens, j+inN+cn, v)
	if un == 0 || unit == "hour" {
		return "", 0, false
	}
	n := inN + cn + un
	switch unit {
	case "day":
		return addDays(ctx.today, count), n, true
	case "week":
		return addDays(ctx.today, 7*count), n, true
	default:
		return addMonths(ctx.today, count), n, true
	}
}

func resolveMonthDay(today string, year, month, day int) string {
	if year != 0 {
		if isValidDate(year, month, day) {
			return toISO(year, month, day)
		}
		return ""
	}
	return nextOccurrence(today, month, day)
}

// monthTextBefore reports whether the token before i is a word after which a
// month name alone stays text, in any active language.
func monthTextBefore(tokens []token, i int, ctx *dateCtx) bool {
	if i == 0 || tokens[i-1].quoted {
		return false
	}
	for _, v := range ctx.vocabs {
		if phraseAt(tokens, i-1, v.MonthTextBefore) == 1 {
			return true
		}
	}
	return false
}

// fullDateAt reads a day and month ("1 mrt", "March 3", with a year or not) or
// a numeric date at j; a month alone is not one.
func fullDateAt(tokens []token, j int, v *Vocab, ctx *dateCtx) (string, int, bool) {
	if date, n, ok := monthDayAt(tokens, j, v, ctx); ok && n > 1 {
		return date, n, true
	}
	return numericDateAt(tokens, j, ctx)
}

func monthDayAt(tokens []token, j int, v *Vocab, ctx *dateCtx) (string, int, bool) {
	if d1 := dayNumber(tok(tokens, j)); d1 > 0 {
		k := j + 1
		k += phraseAt(tokens, k, v.OfWords)
		if m := monthAt(tokens, k, v, true); m > 0 {
			k++
			y := yearAt(tok(tokens, k))
			if y > 0 {
				k++
			}
			date := resolveMonthDay(ctx.today, y, m, d1)
			return date, k - j, date != ""
		}
	}
	if mAbbr := monthAt(tokens, j, v, true); mAbbr > 0 {
		if d2 := dayNumber(tok(tokens, j+1)); d2 > 0 {
			k := j + 2
			y := yearAt(tok(tokens, k))
			if y > 0 {
				k++
			}
			date := resolveMonthDay(ctx.today, y, mAbbr, d2)
			return date, k - j, date != ""
		}
		if mFull := monthAt(tokens, j, v, false); mFull > 0 {
			date := resolveMonthDay(ctx.today, 0, mFull, 1)
			return date, 1, date != ""
		}
	}
	return "", 0, false
}

var (
	isoRE = regexp.MustCompile(`^(\d{4})-(\d{1,2})-(\d{1,2})$`)
	// numericRE stands in for the JS /^(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{2}|\d{4}))?\.?$/:
	// RE2 has no back-reference, so the separators are compared below.
	numericRE = regexp.MustCompile(`^(\d{1,2})([/.-])(\d{1,2})(?:([/.-])(\d{2}|\d{4}))?(\.?)$`)
)

// dateWordBefore reports whether a phrase that introduces a date ("on", "by",
// "until", "bis zum") ends right before token j.
func dateWordBefore(tokens []token, j int, ctx *dateCtx) bool {
	for _, v := range ctx.vocabs {
		for _, list := range [][]string{v.Before, v.ByWords, v.UntilWords} {
			for n := 1; n <= 3 && n <= j; n++ {
				if phraseAt(tokens, j-n, list) == n {
					return true
				}
			}
		}
	}
	return false
}

func numericDateAt(tokens []token, j int, ctx *dateCtx) (string, int, bool) {
	t := tok(tokens, j)
	if t == nil {
		return "", 0, false
	}
	if m := isoRE.FindStringSubmatch(t.norm); m != nil {
		y, _ := strconv.Atoi(m[1])
		mo, _ := strconv.Atoi(m[2])
		d, _ := strconv.Atoi(m[3])
		if isValidDate(y, mo, d) {
			return toISO(y, mo, d), 1, true
		}
		return "", 0, false
	}
	m := numericRE.FindStringSubmatch(t.norm)
	if m == nil || (m[4] != "" && m[4] != m[2]) {
		return "", 0, false
	}
	dotted := m[2] == "."
	// "3-4 tomatoes" is a range in a quick-add line: month first, a dashed day and month
	// without a year is a date only after "on", "by", "until" and the like ("3/4" and
	// "3-4-2027" always are). Day-first languages write "3-3" for a date (dash-ranges D1).
	if m[2] == "-" && m[5] == "" && ctx.dashRanges && ctx.dayMonthOrder != "DM" && !dateWordBefore(tokens, j, ctx) {
		return "", 0, false
	}
	if strings.HasSuffix(t.norm, ".") && !dotted {
		return "", 0, false
	}
	if dotted && ctx.dayMonthOrder != "DM" {
		return "", 0, false
	}
	a, _ := strconv.Atoi(m[1])
	b, _ := strconv.Atoi(m[3])
	year := 0
	if m[5] != "" {
		year, _ = strconv.Atoi(m[5])
		if year < 100 {
			year += 2000
		}
	}
	day, month := b, a
	if ctx.dayMonthOrder == "DM" {
		day, month = a, b
	}
	probe := year
	if probe == 0 {
		probe, _, _ = fromISO(ctx.today)
	}
	if !dotted && !isValidDate(probe, month, day) && isValidDate(probe, day, month) {
		day, month = month, day
	}
	date := resolveMonthDay(ctx.today, year, month, day)
	return date, 1, date != ""
}

// ---- times ----

func matchTimeAt(tokens []token, i int, ctx *dateCtx) *timeMatch {
	if tok(tokens, i) == nil {
		return nil
	}
	var best *timeMatch
	consider := func(m *timeMatch) {
		if m != nil && (best == nil || m.to > best.to) {
			best = m
		}
	}
	anyHourSuffix := false
	for _, v := range ctx.vocabs {
		anyHourSuffix = anyHourSuffix || v.HourSuffixH
	}
	for _, v := range ctx.vocabs {
		consider(inTimeAt(tokens, i, v, ctx))
		at := phraseAt(tokens, i, v.AtWords)
		j := i + at
		if n, t, ok := lookupAt(tokens, j, v.TimeWords); ok {
			consider(&timeMatch{time: t, from: i, to: j + n})
		}
		if t, n, ok := clockAt(tokens, j, v, at > 0, anyHourSuffix); ok {
			consider(&timeMatch{time: t, from: i, to: j + n})
		}
		if t, mins, n, ok := rangeAt(tokens, j, at > 0); ok {
			consider(&timeMatch{time: t, minutes: mins, from: i, to: j + n})
		}
	}
	return best
}

var (
	rangeRE    = regexp.MustCompile(`^(\d{1,2})(?::(\d{2}))?(am|pm|a\.m\.|p\.m\.)?[-–](\d{1,2})(?::(\d{2}))?(am|pm|a\.m\.|p\.m\.)?$`)
	meridiemRE = regexp.MustCompile(`^(am|pm|a\.m\.|p\.m\.)$`)
)

// rangeAt reads a time range at token j (quick-add-time-ranges D1):
// "15:00-16:30", "15-16", "3-4pm", "3pm-4:30pm", "9:30–11", with a hyphen or an
// en dash and spaces or not. Up to five tokens read as one; a token joins only
// next to the dash or as an am/pm word, so "1 3-4pm" is not "13-4pm". Two bare
// hours are a range only after an "at" word or when the end is 13 or later
// ("3-4 tomatoes" stays text). The range must end after it starts: one past
// midnight is not a range. Mirrors rangeAt in web/src/lib/nlp/dates.ts.
func rangeAt(tokens []token, j int, afterAt bool) (string, int, int, bool) {
	var bestT string
	bestM, bestN := 0, 0
	joined := ""
	dash := func(s string, end bool) bool {
		if end {
			return strings.HasSuffix(s, "-") || strings.HasSuffix(s, "–")
		}
		return strings.HasPrefix(s, "-") || strings.HasPrefix(s, "–")
	}
	for n := 1; n <= 5 && j+n <= len(tokens); n++ {
		t := tokens[j+n-1]
		if t.quoted {
			break
		}
		if n > 1 && !dash(t.norm, false) && !dash(joined, true) && !meridiemRE.MatchString(t.norm) {
			break
		}
		joined += t.norm
		if tm, mins, ok := readRange(joined, afterAt); ok {
			bestT, bestM, bestN = tm, mins, n
		}
	}
	return bestT, bestM, bestN, bestN > 0
}

func readRange(s string, afterAt bool) (string, int, bool) {
	m := rangeRE.FindStringSubmatch(s)
	if m == nil {
		return "", 0, false
	}
	atoi := func(x string) int { n, _ := strconv.Atoi(x); return n }
	sh, sm, eh, em := atoi(m[1]), atoi(m[2]), atoi(m[4]), atoi(m[5])
	if sm > 59 || em > 59 {
		return "", 0, false
	}
	if m[2] == "" && m[3] == "" && m[5] == "" && m[6] == "" && !afterAt && eh < 13 {
		return "", 0, false
	}
	hour := func(h int, mer string) int {
		if mer == "" {
			if h > 23 {
				return -1
			}
			return h
		}
		if h < 1 || h > 12 {
			return -1
		}
		return to24(h, strings.HasPrefix(mer, "p"))
	}
	h0, h1 := hour(sh, m[3]), hour(eh, m[6])
	if h0 < 0 || h1 < 0 {
		return "", 0, false
	}
	start, end := h0*60+sm, h1*60+em
	// An am or pm on one end reaches the other when it keeps the start before the end ("3-4pm" is 15:00).
	if m[3] == "" && m[6] != "" && sh >= 1 && sh <= 12 {
		if s := to24(sh, strings.HasPrefix(m[6], "p"))*60 + sm; s < end {
			start = s
		}
	}
	if m[6] == "" && m[3] != "" && eh >= 1 && eh <= 12 {
		if e := to24(eh, strings.HasPrefix(m[3], "p"))*60 + em; e > start {
			end = e
		}
	}
	if end <= start {
		return "", 0, false
	}
	return clock(start/60, start%60), end - start, true
}

// inTimeAt reads "in N hours" and "in N minutes": that clock time from now,
// rolling past midnight into the following days.
func inTimeAt(tokens []token, i int, v *Vocab, ctx *dateCtx) *timeMatch {
	if ctx.now == "" {
		return nil
	}
	inN := phraseAt(tokens, i, v.InWords)
	if inN == 0 {
		return nil
	}
	cn, count, ok := relativeCountAt(tokens, i+inN, v)
	if !ok {
		return nil
	}
	k := i + inN + cn
	minutes := 60
	un, unit := unitAt(tokens, k, v)
	if un == 0 || unit != "hour" {
		if un = phraseAt(tokens, k, v.Units.Minute); un == 0 {
			return nil
		}
		minutes = 1
	}
	var h, m int
	fmt.Sscanf(ctx.now, "%d:%d", &h, &m)
	total := h*60 + m + count*minutes
	return &timeMatch{time: clock(total/60%24, total%60), date: addDays(ctx.today, total/(24*60)), from: i, to: k + un}
}

var (
	hmRE    = regexp.MustCompile(`^(\d{1,2}):(\d{2})(am|pm|a\.m\.|p\.m\.)?$`)
	hdotmRE = regexp.MustCompile(`^(\d{1,2})\.(\d{2})$`)
	h12RE   = regexp.MustCompile(`^(\d{1,2})(am|pm|a\.m\.|p\.m\.)$`)
	hhRE    = regexp.MustCompile(`^(\d{1,2})h(\d{2})?$`)
	hRE     = regexp.MustCompile(`^(\d{1,2})$`)
)

func meridiem(tokens []token, k int, v *Vocab) (n int, pm, ok bool) {
	if n := phraseAt(tokens, k, v.Pm); n > 0 {
		return n, true, true
	}
	if n := phraseAt(tokens, k, v.Am); n > 0 {
		return n, false, true
	}
	return 0, false, false
}

// halfAt reads "half 4" (Dutch "om half 4", more-languages D3): half an hour
// before the hour, 03:30, or 15:30 with a pm word after it ("'s middags"). Only
// after an "at" word or before an am or pm word.
func halfAt(tokens []token, j int, v *Vocab, afterAt bool) (string, int, bool) {
	half := phraseAt(tokens, j, v.HalfWords)
	t := tok(tokens, j+half)
	if half == 0 || t == nil || !hRE.MatchString(t.norm) {
		return "", 0, false
	}
	h, _ := strconv.Atoi(t.norm)
	if an, pm, ok := meridiem(tokens, j+half+1, v); ok {
		if h < 1 || h > 12 {
			return "", 0, false
		}
		base := h - 1
		if h == 1 {
			base = 12
		}
		return clock(to24(base, pm), 30), half + 1 + an, true
	}
	if !afterAt || h < 1 || h > 24 {
		return "", 0, false
	}
	return clock(h-1, 30), half + 1, true
}

func to24(h int, pm bool) int {
	if h == 12 {
		if pm {
			return 12
		}
		return 0
	}
	if pm {
		return h + 12
	}
	return h
}

func clockAt(tokens []token, j int, v *Vocab, afterAt, hourSuffix bool) (string, int, bool) {
	t := tok(tokens, j)
	if t == nil {
		return "", 0, false
	}
	if t, n, ok := halfAt(tokens, j, v, afterAt); ok {
		return t, n, true
	}
	s := t.norm
	atoi := func(x string) int { n, _ := strconv.Atoi(x); return n }
	hourWord := func(k int) int { return phraseAt(tokens, k, v.HourWords) }
	if m := hmRE.FindStringSubmatch(s); m != nil {
		h, mins := atoi(m[1]), atoi(m[2])
		if mins > 59 {
			return "", 0, false
		}
		an, pm, ok := 0, false, false
		if m[3] != "" {
			pm, ok = strings.HasPrefix(m[3], "p"), true
		} else {
			an, pm, ok = meridiem(tokens, j+1, v)
		}
		if ok {
			if h < 1 || h > 12 {
				return "", 0, false
			}
			return clock(to24(h, pm), mins), 1 + an, true
		}
		if h > 23 {
			return "", 0, false
		}
		return clock(h, mins), 1 + hourWord(j+1), true
	}
	if m := hdotmRE.FindStringSubmatch(s); m != nil {
		h, mins := atoi(m[1]), atoi(m[2])
		hw := hourWord(j + 1)
		if (!afterAt && hw == 0) || h > 23 || mins > 59 {
			return "", 0, false
		}
		return clock(h, mins), 1 + hw, true
	}
	if m := h12RE.FindStringSubmatch(s); m != nil {
		h := atoi(m[1])
		if h < 1 || h > 12 {
			return "", 0, false
		}
		return clock(to24(h, strings.HasPrefix(m[2], "p")), 0), 1, true
	}
	if m := hhRE.FindStringSubmatch(s); m != nil {
		h := atoi(m[1])
		mins := 0
		if m[2] != "" {
			mins = atoi(m[2])
		}
		if h > 23 || mins > 59 {
			return "", 0, false
		}
		if m[2] == "" && !afterAt && !hourSuffix {
			return "", 0, false
		}
		return clock(h, mins), 1, true
	}
	if m := hRE.FindStringSubmatch(s); m != nil {
		h := atoi(m[1])
		if an, pm, ok := meridiem(tokens, j+1, v); ok {
			if h < 1 || h > 12 {
				return "", 0, false
			}
			return clock(to24(h, pm), 0), 1 + an, true
		}
		hw := hourWord(j + 1)
		// "3 uur 's middags": an am or pm word after the hour word.
		if hw > 0 && h >= 1 && h <= 12 {
			if an, pm, ok := meridiem(tokens, j+1+hw, v); ok {
				return clock(to24(h, pm), 0), 1 + hw + an, true
			}
		}
		if (!afterAt && hw == 0) || h > 23 {
			return "", 0, false
		}
		return clock(h, 0), 1 + hw, true
	}
	return "", 0, false
}
