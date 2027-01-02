package quickadd

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
)

type recMatch struct {
	rule     string
	from, to int
	// literal marks a phrase the grammar cannot express ("every 2 Mondays",
	// quick-add-nth-weekday D3): it wins the longest-match comparison like any
	// match but records no attribute, so it stays whole in the title.
	literal bool
	// start is the date of a start phrase next to the rule ("starting
	// tomorrow", quick-add-weekday-recurrence D3): the series starts on its
	// first date on or after it.
	start string
}

// recPattern is a pattern after "every"; monthly patterns accept the "of the
// month" tail (quick-add-nth-weekday D2).
type recPattern struct {
	n       int
	text    string
	monthly bool
}

var (
	weekdayEN = []string{"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}
	ordinalEN = map[int]string{1: "1st", 2: "2nd", 3: "3rd", 4: "4th", -1: "last"}
	digitsRE  = regexp.MustCompile(`^\d+$`)
	day2RE    = regexp.MustCompile(`^\d{1,2}$`)
	count3RE  = regexp.MustCompile(`^\d{1,3}$`)
)

func canonical(rule string) (string, bool) {
	c, err := recurrence.Canonicalize(rule)
	return c, err == nil
}

func recUnitAt(tokens []token, i int, v *Vocab) (int, string) {
	for _, u := range []struct {
		name  string
		words []string
	}{{"day", v.Units.Day}, {"week", v.Units.Week}, {"month", v.Units.Month}, {"year", v.Units.Year}} {
		if n := phraseAt(tokens, i, u.words); n > 0 {
			return n, u.name
		}
	}
	return 0, ""
}

func anyUnitAt(tokens []token, i int, v *Vocab) bool {
	for _, w := range [][]string{v.Units.Minute, v.Units.Hour, v.Units.Day, v.Units.Week, v.Units.Month, v.Units.Year} {
		if phraseAt(tokens, i, w) > 0 {
			return true
		}
	}
	return false
}

// weekdayPluralAt is a weekday at i, or its plural after "every": Romance plurals
// without their final s, hyphenated ones without the s of each part
// ("segundas-feiras"), German ones without their final e ("Montage").
func weekdayPluralAt(tokens []token, i int, v *Vocab) int {
	if wd := weekdayAt(tokens, i, v); wd >= 0 {
		return wd
	}
	t := tok(tokens, i)
	if t == nil {
		return -1
	}
	for _, stem := range pluralStems(t.norm) {
		stripped := *t
		stripped.norm = stem
		if wd := weekdayAt([]token{stripped}, 0, v); wd >= 0 {
			return wd
		}
	}
	return -1
}

// pluralStems mirrors pluralStems in web/src/lib/nlp/recurrence.ts; lengths are
// in UTF-16 units there and bytes here, which agree on the folded ASCII weekdays.
func pluralStems(norm string) []string {
	var out []string
	if len(norm) >= 4 && strings.HasSuffix(norm, "s") {
		out = append(out, norm[:len(norm)-1])
	}
	if len(norm) >= 6 && strings.HasSuffix(norm, "e") {
		out = append(out, norm[:len(norm)-1])
	}
	if strings.Contains(norm, "-") {
		parts := strings.Split(norm, "-")
		for i, p := range parts {
			parts[i] = strings.TrimSuffix(p, "s")
		}
		out = append(out, strings.Join(parts, "-"))
	}
	return out
}

func dayPattern(day int) string {
	return fmt.Sprintf("%d%s", day, daySuffix(day))
}

func monthDaySuffixAt(tokens []token, k int, v *Vocab) int {
	if len(v.MonthDayAfter) == 0 {
		return 0
	}
	return phraseAt(tokens, k, v.MonthDayAfter)
}

// dayFollowedByConflict reports whether a day number right before token k
// belongs to a unit, weekday, month, count-of-times or clock marker instead.
func dayFollowedByConflict(tokens []token, k int, v *Vocab, ctx *dateCtx) bool {
	if anyUnitAt(tokens, k, v) || weekdayPluralAt(tokens, k, v) >= 0 || phraseAt(tokens, k, v.WeekdayAll) > 0 {
		return true
	}
	for _, w := range ctx.vocabs {
		of := phraseAt(tokens, k, w.OfWords)
		if monthAt(tokens, k+of, w, true) > 0 {
			return true
		}
		if phraseAt(tokens, k, w.TimesWords.After) > 0 || phraseAt(tokens, k, w.HourWords) > 0 ||
			phraseAt(tokens, k, w.Am) > 0 || phraseAt(tokens, k, w.Pm) > 0 {
			return true
		}
	}
	return false
}

// monthDayNumberAt reads a day-of-month number (1–31) at token k: an ordinal
// ("15th", "15e", "15.", "15-го", "15'inde"), or a bare cardinal when allowBare
// is true or a language-specific day word follows ("15 числа").
func monthDayNumberAt(tokens []token, k int, v *Vocab, ctx *dateCtx, allowBare bool) (int, int, bool) {
	t := tok(tokens, k)
	if t == nil {
		return 0, 0, false
	}
	if ord := dayOrdinal(t); ord > 0 {
		suffix := monthDaySuffixAt(tokens, k+1, v)
		if suffix == 0 && dayFollowedByConflict(tokens, k+1, v, ctx) {
			return 0, 0, false
		}
		return 1 + suffix, ord, true
	}
	if !day2RE.MatchString(t.norm) {
		return 0, 0, false
	}
	day, _ := strconv.Atoi(t.norm)
	if day < 1 || day > 31 {
		return 0, 0, false
	}
	suffix := monthDaySuffixAt(tokens, k+1, v)
	if !allowBare && suffix == 0 {
		return 0, 0, false
	}
	if suffix == 0 && dayFollowedByConflict(tokens, k+1, v, ctx) {
		return 0, 0, false
	}
	return 1 + suffix, day, true
}

// monthDayOnAt reads an optional "on" word before a month day, skipping words
// that also introduce clock times (Portuguese "às", Russian "в").
func monthDayOnAt(tokens []token, j int, v *Vocab) int {
	if phraseAt(tokens, j, v.AtWords) > 0 {
		return 0
	}
	return phraseAt(tokens, j, v.WeekOnWords)
}

// monthDayTailAt reads a day-of-month tail after a monthly head ("every month
// on the 15th", "mensuellement le 15", "todo mês no dia 15").
func monthDayTailAt(tokens []token, k int, v *Vocab, ctx *dateCtx) (int, int, bool) {
	j := k
	on := monthDayOnAt(tokens, j, v)
	j += on
	art := phraseAt(tokens, j, v.OrdinalArticles)
	j += art
	dayUnit := 0
	if v.CardinalMonthDays {
		dayUnit = phraseAt(tokens, j, v.Units.Day)
	}
	j += dayUnit
	allowBare := v.CardinalMonthDays && (on > 0 || art > 0 || dayUnit > 0)
	n, day, ok := monthDayNumberAt(tokens, j, v, ctx, allowBare)
	if !ok {
		return 0, 0, false
	}
	return j + n - k, day, true
}

// leadingMonthDayAt reads a leading day-of-month phrase with a recurring "of
// every month" tail ("on the 15th of every month", "le 15 de chaque mois").
func leadingMonthDayAt(tokens []token, i int, v *Vocab, ctx *dateCtx) (int, int, bool) {
	j := i
	j += monthDayOnAt(tokens, j, v)
	j += phraseAt(tokens, j, v.OrdinalArticles)
	if v.CardinalMonthDays {
		j += phraseAt(tokens, j, v.Units.Day)
	}
	n, day, ok := monthDayNumberAt(tokens, j, v, ctx, v.CardinalMonthDays)
	if !ok {
		return 0, 0, false
	}
	ofm := phraseAt(tokens, j+n, v.recurringOfMonth)
	if ofm == 0 {
		return 0, 0, false
	}
	return j + n + ofm - i, day, true
}

// leadingOrdinalAt reads a leading ordinal with a recurring "of every month" tail
// ("last friday of every month", "le dernier jour de chaque mois"): the pattern
// "every" would take. "of the month" is one date.
func leadingOrdinalAt(tokens []token, i int, v *Vocab, ctx *dateCtx) (int, string) {
	j := i + monthDayOnAt(tokens, i, v)
	j += phraseAt(tokens, j, v.OrdinalArticles)
	p := patternAt(tokens, j, v, ctx)
	if p == nil || !p.monthly {
		return 0, ""
	}
	ofm := phraseAt(tokens, j+p.n, v.recurringOfMonth)
	if ofm == 0 {
		return 0, ""
	}
	return j + p.n + ofm - i, p.text
}

func ordinalAt(tokens []token, i int, v *Vocab) (int, int, bool) {
	t := tok(tokens, i)
	if t == nil {
		return 0, 0, false
	}
	if d := dayOrdinal(t); d > 0 {
		return 1, d, true
	}
	if n, val, ok := lookupAt(tokens, i, v.Ordinals); ok {
		return n, val, true
	}
	return 0, 0, false
}

func daySuffix(n int) string {
	switch {
	case n%10 == 1 && n != 11:
		return "st"
	case n%10 == 2 && n != 12:
		return "nd"
	case n%10 == 3 && n != 13:
		return "rd"
	}
	return "th"
}

// ordinalIntervalAt reads an ordinal number before a unit as an interval ("every
// 2nd week", "jede 2. Woche"): its count, or 0. Before "of the month" it is a day
// of the month instead.
func ordinalIntervalAt(tokens []token, k int, v *Vocab, ctx *dateCtx) int {
	t := tok(tokens, k)
	if t == nil || t.quoted {
		return 0
	}
	count := dayOrdinal(t)
	if count < 2 || strings.HasSuffix(t.text, ",") || strings.HasSuffix(t.text, ";") || !anyUnitAt(tokens, k+1, v) {
		return 0
	}
	if n, _ := recUnitAt(tokens, k+1, v); n > 0 && ofMonthAt(tokens, k+1+n, ctx) > 0 {
		return 0
	}
	return count
}

func patternAt(tokens []token, k int, v *Vocab, ctx *dateCtx) *recPattern {
	if all := phraseAt(tokens, k, v.WeekdayAll); all > 0 {
		return &recPattern{all, "weekday", false}
	}
	count := 0
	if t := tok(tokens, k); t != nil {
		number := t.norm
		if v.DottedIntervalCounts && anyUnitAt(tokens, k+1, v) {
			number = strings.TrimSuffix(number, ".")
		}
		if count3RE.MatchString(number) {
			count, _ = strconv.Atoi(number)
		}
	}
	skip := 0
	if count > 0 {
		skip = 1
	} else if n, c, ok := lookupAt(tokens, k, v.CountWords); ok && c > 0 {
		skip, count = n, c
	} else if c := ordinalIntervalAt(tokens, k, v, ctx); c > 0 {
		skip, count = 1, c
	}
	if un, unit := recUnitAt(tokens, k+skip, v); un > 0 {
		if count == 0 && unit == "day" && v.CardinalMonthDays {
			if mn, day, ok := monthDayNumberAt(tokens, k+un, v, ctx, true); ok && monthDayEndsAt(tokens, k+un+mn, v, ctx) {
				return &recPattern{un + mn, dayPattern(day), true}
			}
		}
		n, text := skip+un, unit
		if count > 0 && count != 1 {
			text = fmt.Sprintf("%d %ss", count, unit)
		}
		// "[N] weeks on <weekdays>" (quick-add-weekday-recurrence D1).
		if unit == "week" {
			if on, days := weeksOnAt(tokens, k+n, v); on > 0 {
				return &recPattern{n + on, text + " on " + days, false}
			}
		}
		if tn, day, yearly := nthWeekdayTailAt(tokens, k+n, v, unit, max(count, 1)); tn > 0 {
			if yearly == "" {
				yearly = text + " on the " + day
			}
			return &recPattern{n + tn, yearly, false}
		}
		return &recPattern{n, text, false}
	}
	if count > 0 && anyUnitAt(tokens, k+skip, v) {
		return nil
	}
	// ordinal weekday: "2nd monday", "2e lundis", "segunda segunda-feira" (quick-add-nth-weekday D3)
	if on, val, ok := weekdayOrdinalAt(tokens, k, v, func(w int) bool { return weekdayPluralAt(tokens, w, v) >= 0 }); ok {
		return ofAMonth(tokens, k+on+1, v, &recPattern{on + 1, ordinalEN[val] + " " + weekdayEN[weekdayPluralAt(tokens, k+on, v)], true})
	}
	if on, val, ok := ordinalAt(tokens, k, v); ok {
		j := k + on
		if wd := weekdayPluralAt(tokens, j, v); wd >= 0 && val <= 4 {
			return ofAMonth(tokens, j+1, v, &recPattern{on + 1, ordinalEN[val] + " " + weekdayEN[wd], true})
		}
		// "1st weekday" … "last weekday": the n-th Monday-to-Friday day of the month.
		if val <= 4 {
			if w := phraseAt(tokens, j, v.WeekdayAll); w > 0 {
				return &recPattern{on + w, ordinalEN[val] + " weekday", true}
			}
		}
		if val == -1 {
			if d := phraseAt(tokens, j, v.Units.Day); d > 0 {
				return &recPattern{on + d, "last day", true}
			}
			return nil
		}
		if t := tokens[k].norm; t != "" && t[0] >= '0' && t[0] <= '9' && val >= 1 && val <= 31 {
			if n, unit := recUnitAt(tokens, j, v); n > 0 && ofMonthAt(tokens, j+n, ctx) > 0 {
				// "every 2nd day of the month"; "every 2nd week of the month" is not expressible.
				if unit == "day" {
					return &recPattern{on + n, dayPattern(val), true}
				}
				return nil
			}
			return &recPattern{on + monthDaySuffixAt(tokens, j, v), dayPattern(val), true}
		}
		return nil
	}
	if mn, day, ok := monthDayNumberAt(tokens, k, v, ctx, v.CardinalMonthDays); ok {
		return &recPattern{mn, dayPattern(day), true}
	}
	if n, days := weekdayListAt(tokens, k, v); n > 0 {
		return &recPattern{n, days, false}
	}
	return nil
}

// weekdayListAt reads a weekday list at k ("Mon, Wed and Fri") and returns its
// token count and the rule's English list, or 0.
func weekdayListAt(tokens []token, k int, v *Vocab) (int, string) {
	var days []string
	j := k
	for {
		wd := weekdayPluralAt(tokens, j, v)
		if wd < 0 {
			break
		}
		days = append(days, weekdayEN[wd])
		j++
		if and := phraseAt(tokens, j, v.AndWords); and > 0 && weekdayPluralAt(tokens, j+and, v) >= 0 {
			j += and
			continue
		}
		if strings.HasSuffix(tokens[j-1].text, ",") || strings.HasSuffix(tokens[j-1].text, ";") {
			if weekdayPluralAt(tokens, j, v) >= 0 {
				continue
			}
		}
		break
	}
	if len(days) > 0 {
		return j - k, strings.Join(days, ", ")
	}
	return 0, ""
}

// countWeekdayAt is a bare count between the "every" word and a weekday ("every
// 2 Mondays", "alle 2 Montage"): the grammar cannot express it, so the caller
// returns a literal match over the phrase. It returns the token count, or 0.
func countWeekdayAt(tokens []token, k int, v *Vocab) int {
	if t := tok(tokens, k); t == nil || !count3RE.MatchString(t.norm) {
		return 0
	}
	if weekdayPluralAt(tokens, k+1, v) >= 0 {
		return 2
	}
	return 0
}

// weeksOnAt reads weekdays following a week interval, with an optional prefix
// when the vocabulary allows bare weekdays (Latvian).
func weeksOnAt(tokens []token, k int, v *Vocab) (int, string) {
	on := phraseAt(tokens, k, v.WeekOnWords)
	if on == 0 && !v.BareWeekdaysAfterWeeks {
		return 0, ""
	}
	if n, days := weekdayListAt(tokens, k+on, v); n > 0 {
		return on + n, days
	}
	return 0, ""
}

// nthWeekdayTailAt reads an ordinal weekday after a month or year unit ("every 3
// months on the first Thursday", "every year on the last Saturday of March";
// #4057). It returns the tokens read, the rule's day ("1st thursday") and, after
// one year, the yearly pattern itself, in the month named or January ("every year
// on the third Monday"). Other units and counts of years read nothing.
func nthWeekdayTailAt(tokens []token, k int, v *Vocab, unit string, count int) (int, string, string) {
	if unit != "month" && (unit != "year" || count != 1) {
		return 0, "", ""
	}
	on := phraseAt(tokens, k, v.WeekOnWords)
	if on == 0 {
		return 0, "", ""
	}
	art := phraseAt(tokens, k+on, v.OrdinalArticles)
	j := k + on + art
	on2, val, ok := weekdayOrdinalAt(tokens, j, v, func(w int) bool { return weekdayPluralAt(tokens, w, v) >= 0 })
	if !ok {
		return 0, "", ""
	}
	day := ordinalEN[val] + " " + weekdayEN[weekdayPluralAt(tokens, j+on2, v)]
	n := on + art + on2 + 1
	if unit == "month" {
		return n, day, ""
	}
	p := ofAMonth(tokens, k+n, v, &recPattern{n, day, true})
	if p.monthly {
		return p.n, day, day + " of january"
	}
	return p.n, day, p.text
}

// everyOtherAt reads "every other" with a unit or a weekday at token i
// (quick-add-month-and-every-other D3): "every other week" is every 2 weeks,
// "every other friday" every 2 weeks on Friday, so the rule keeps its weekday
// whatever the due date (quick-add-weekday-recurrence D1). Also the French form
// around the noun, "un vendredi sur deux". It returns the token count and the
// pattern after "every", or n == 0.
func everyOtherAt(tokens []token, i int, v *Vocab) (int, string) {
	noun := func(k int) (int, string) {
		if n, unit := recUnitAt(tokens, k, v); n > 0 {
			if unit == "week" {
				if on, days := weeksOnAt(tokens, k+n, v); on > 0 {
					return n + on, "2 weeks on " + days
				}
			}
			if unit == "month" {
				if tn, day, _ := nthWeekdayTailAt(tokens, k+n, v, unit, 2); tn > 0 {
					return n + tn, "2 months on the " + day
				}
			}
			return n, "2 " + unit + "s"
		}
		if wd := weekdayPluralAt(tokens, k, v); wd >= 0 {
			return 1, "2 weeks on " + weekdayEN[wd]
		}
		return 0, ""
	}
	if ev := phraseAt(tokens, i, v.EveryOther); ev > 0 {
		n, pattern := noun(i + ev)
		if n == 0 {
			return 0, ""
		}
		return ev + n, pattern
	}
	pre := phraseAt(tokens, i, v.EveryOtherAround.Before)
	if pre == 0 {
		return 0, ""
	}
	n, pattern := noun(i + pre)
	if n == 0 {
		return 0, ""
	}
	post := phraseAt(tokens, i+pre+n, v.EveryOtherAround.After)
	if post == 0 {
		return 0, ""
	}
	return pre + n + post, pattern
}

// anyPhraseAt is the longest phrase of a vocabulary list at token k across the
// active languages.
func anyPhraseAt(tokens []token, k int, ctx *dateCtx, pick func(*Vocab) []string) int {
	n := 0
	for _, w := range ctx.vocabs {
		n = max(n, phraseAt(tokens, k, pick(w)))
	}
	return n
}

func repeatWords(v *Vocab) []string { return v.RepeatWords }

// startAt reads a start phrase at k ("starting tomorrow", "ab Montag", "à
// partir du 3 mars") and returns its date and the token after it, or ok=false.
func startAt(tokens []token, k int, ctx *dateCtx) (date string, to int, ok bool) {
	sw := anyPhraseAt(tokens, k, ctx, func(v *Vocab) []string { return v.StartWords })
	if sw == 0 {
		return "", 0, false
	}
	dm := matchDateAt(tokens, k+sw, ctx)
	if dm == nil {
		return "", 0, false
	}
	return dm.date, dm.to, true
}

// recEnds reads the optional end condition after a rule ending before token k
// (until <date phrase>, for N times) in every active language and returns the
// rule with it and the token after it.
func recEnds(tokens []token, rule string, k int, ctx *dateCtx) (string, int) {
	tail := func(pick func(*Vocab) []string) int { return anyPhraseAt(tokens, k, ctx, pick) }
	if until := tail(func(w *Vocab) []string { return w.UntilWords }); until > 0 {
		if dm := matchDateAt(tokens, k+until, ctx); dm != nil {
			if _, ok := canonical(rule + " until " + dm.date); ok {
				rule += " until " + dm.date
				k = dm.to
			}
		}
		return rule, k
	}
	for _, w := range ctx.vocabs {
		pre := phraseAt(tokens, k, w.TimesWords.Before)
		cn, count, ok := countAt(tokens, k+pre, w)
		if !ok || !digitsRE.MatchString(tokens[k+pre].norm) {
			continue
		}
		post := phraseAt(tokens, k+pre+cn, w.TimesWords.After)
		if post == 0 {
			continue
		}
		if _, ok := canonical(fmt.Sprintf("%s for %d times", rule, count)); ok {
			return fmt.Sprintf("%s for %d times", rule, count), k + pre + cn + post
		}
	}
	return rule, k
}

// matchRecurrenceAt is the longest recurrence phrase at token i with what may
// surround it (quick-add-weekday-recurrence D3, D4): a connector before it
// ("and repeat", "und dann") and a start phrase before or after it ("starting
// today every other Saturday", "every day from Monday"), which go with the
// rule only when a rule follows or precedes them, so "Repeat the test" keeps
// its words.
func matchRecurrenceAt(tokens []token, i int, ctx *dateCtx) *recMatch {
	if tok(tokens, i) == nil {
		return nil
	}
	k := i + anyPhraseAt(tokens, i, ctx, repeatWords)
	leadDate, leadTo, lead := startAt(tokens, k, ctx)
	if lead {
		k = leadTo + anyPhraseAt(tokens, leadTo, ctx, repeatWords)
	}
	if k == i {
		return ruleAt(tokens, i, ctx)
	}
	m := ruleAt(tokens, k, ctx)
	if m == nil || m.literal {
		return ruleAt(tokens, i, ctx)
	}
	m.from = i
	if lead && m.start == "" {
		m.start = leadDate
	}
	return m
}

// ruleAt is the longest rule at token i across the active vocabularies, with
// its tails: of the month, after completion, until, for N times and a start
// phrase.
func ruleAt(tokens []token, i int, ctx *dateCtx) *recMatch {
	if tok(tokens, i) == nil {
		return nil
	}
	var best *recMatch
	// consider keeps a head (the pattern after "every", ending before token k)
	// with its tails when it is longer than the best so far. A start phrase
	// may come before or after the until and for N times tails.
	consider := func(pattern string, k int) {
		rule := "every " + pattern
		if ac := anyPhraseAt(tokens, k, ctx, func(w *Vocab) []string { return w.AfterCompl }); ac > 0 {
			if _, ok := canonical(rule + " after completion"); ok {
				rule += " after completion"
				k += ac
			}
		}
		start, to, hasStart := startAt(tokens, k, ctx)
		if hasStart {
			k = to
		}
		rule, k = recEnds(tokens, rule, k, ctx)
		if !hasStart {
			if start, to, hasStart = startAt(tokens, k, ctx); hasStart {
				k = to
			}
		}
		c, ok := canonical(rule)
		if ok && (best == nil || k > best.to) {
			best = &recMatch{rule: c, from: i, to: k, start: start}
		}
	}
	for _, v := range ctx.vocabs {
		// "every other" first: on a tie it wins over the ordinal reading of
		// "jeden zweiten Freitag".
		if n, pattern := everyOtherAt(tokens, i, v); n > 0 {
			consider(pattern, i+n)
		}
		if n, day, ok := leadingMonthDayAt(tokens, i, v, ctx); ok {
			consider(dayPattern(day), i+n)
		}
		if n, pattern := leadingOrdinalAt(tokens, i, v, ctx); n > 0 {
			consider(pattern, i+n)
		}
		if n, p, ok := lookupAt(tokens, i, v.EveryOne); ok {
			if p == "month" {
				if tn, day, ok := monthDayTailAt(tokens, i+n, v, ctx); ok {
					end := i + n + tn
					consider(dayPattern(day), end+ofMonthAt(tokens, end, ctx))
					continue
				}
			}
			consider(p, i+n)
			continue
		}
		ev := phraseAt(tokens, i, v.Every)
		if ev == 0 {
			continue
		}
		p := patternAt(tokens, i+ev, v, ctx)
		if p == nil {
			if n := countWeekdayAt(tokens, i+ev, v); n > 0 && (best == nil || i+ev+n > best.to) {
				best = &recMatch{from: i, to: i + ev + n, literal: true}
			}
			continue
		}
		if p.text == "month" {
			if tn, day, ok := monthDayTailAt(tokens, i+ev+p.n, v, ctx); ok {
				end := i + ev + p.n + tn
				consider(dayPattern(day), end+ofMonthAt(tokens, end, ctx))
				continue
			}
		}
		k := i + ev + p.n
		if p.monthly {
			k += ofMonthAt(tokens, k, ctx)
		}
		consider(p.text, k)
	}
	return best
}

var monthEN = [...]string{"", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"}

// ofAMonth makes an ordinal weekday followed by a month ("last sunday in march",
// "letzten Sonntag im März") yearly: `every last sunday of march`
// (yearly-weekday-of-month D3), with the words one-off dates read. Otherwise p.
func ofAMonth(tokens []token, k int, v *Vocab, p *recPattern) *recPattern {
	of := phraseAt(tokens, k, v.OrdinalOf)
	if of == 0 {
		return p
	}
	month := monthAt(tokens, k+of, v, true)
	if month == 0 {
		return p
	}
	return &recPattern{p.n + of + 1, p.text + " of " + monthEN[month], false}
}

// monthDayEndsAt reports whether "every day <N>" ("cada día 15", "todo dia 15") can end
// at token k, so that N is a day of the month: the end of the text, a non-word token, a
// clock "at", "of the month" or "until". "cada día 15 flexiones" stays "every day".
func monthDayEndsAt(tokens []token, k int, v *Vocab, ctx *dateCtx) bool {
	if k >= len(tokens) || tokens[k].quoted {
		return true
	}
	if r, _ := utf8.DecodeRuneInString(tokens[k].norm); !unicode.IsLetter(r) {
		return true
	}
	return phraseAt(tokens, k, v.AtWords) > 0 || phraseAt(tokens, k, v.OfMonthWords) > 0 ||
		anyPhraseAt(tokens, k, ctx, func(w *Vocab) []string { return w.UntilWords }) > 0
}
