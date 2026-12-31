// Package quickadd is the Go port of the web app's quick-add parser
// (web/src/lib/nlp, OpenSpec change quick-add-recurrence, design D5): dates and
// times, #project @label p1 +30m, recurrence and reminder phrases, in seven
// languages. Pure functions over strings and calendar days; the standard
// library only. Shared vectors (web/src/lib/nlp/quickadd.vectors.json) and the
// shared vocabulary file (vocab.json, written by `npm run nlp:vocab`) keep the
// two ports identical.
package quickadd

import (
	_ "embed"
	"encoding/json"
	"slices"
	"strings"
)

//go:embed vocab.json
var vocabJSON []byte

// PartWords are the part words that may follow a date phrase ("tomorrow morning").
type PartWords struct {
	Morning   []string `json:"morning"`
	Afternoon []string `json:"afternoon"`
	Evening   []string `json:"evening"`
}

// Vocab is one language's vocabulary; every phrase is already folded by textutil.FoldWord.
type Vocab struct {
	Code          string         `json:"code"`
	DayMonthOrder string         `json:"dayMonthOrder"`
	DayWords      map[string]int `json:"dayWords"`
	Weekdays      [][]string     `json:"weekdays"`
	Months        []MonthVocab   `json:"months"`
	Before        []string       `json:"before"`
	DeadlineWords []string       `json:"deadlineWords"`
	// ByWords ("by", "bis", "entro", "até") are also Before words: directly
	// before a date with no time after it they make it the deadline, before a
	// time they go with the due time (quick-add-by-deadline D1, D2).
	ByWords []string `json:"byWords"`
	// StartOnWords ("start", "Beginn", "inicio") directly before a date or a
	// time make it the task's start (quick-add-start D1); apart from
	// StartWords, which only give a rule its first date.
	StartOnWords []string `json:"startOnWords"`
	SomedayWords []string `json:"somedayWords"`
	// SectorPhrases are the time sector phrases by the word they mean
	// (time-sectors D8): "this-week" → ["this week", "sometime this week"].
	SectorPhrases map[string][]string `json:"sectorPhrases"`
	EveningWords  []string            `json:"eveningWords"`
	// NowWords make a task due now, today, only as the last word of the title
	// (quick-add-now).
	NowWords []string `json:"nowWords"`
	// ProjectWords and LabelWords are the spoken attribute words
	// (quick-add-spoken-tokens): "project Home" reads as #Home and "label
	// urgent" as @urgent, for an existing name at the end of the title.
	ProjectWords []string `json:"projectWords"`
	LabelWords   []string `json:"labelWords"`
	// MorningWords, AfternoonWords and PartWords are the day-part phrases
	// (OpenSpec change day-parts, D5), read only with Context.DayParts.
	MorningWords     []string          `json:"morningWords"`
	AfternoonWords   []string          `json:"afternoonWords"`
	PartWords        PartWords         `json:"partWords"`
	NextBefore       []string          `json:"nextBefore"`
	NextAfter        []string          `json:"nextAfter"`
	ThisBefore       []string          `json:"thisBefore"`
	InWords          []string          `json:"inWords"`
	OneWords         []string          `json:"oneWords"`
	CountWords       map[string]int    `json:"countWords,omitempty"`
	ImplicitOneUnits []string          `json:"implicitOneUnits,omitempty"`
	Units            Units             `json:"units"`
	OfWords          []string          `json:"ofWords"`
	AtWords          []string          `json:"atWords"`
	HourWords        []string          `json:"hourWords"`
	HourSuffixH      bool              `json:"hourSuffixH"`
	TimeWords        map[string]string `json:"timeWords"`
	Am               []string          `json:"am"`
	Pm               []string          `json:"pm"`
	// HalfWords ("half") put a time half an hour before the hour, Dutch "om
	// half 4" = 03:30; GuardedAbbreviations are weekday abbreviations that are
	// also ordinary words (Dutch "ma", "zo"), read as a weekday only in a date
	// context (more-languages D3).
	HalfWords            []string          `json:"halfWords"`
	GuardedAbbreviations []string          `json:"guardedAbbreviations"`
	Every                []string          `json:"every"`
	EveryOne             map[string]string `json:"everyOne"`
	WeekdayAll           []string          `json:"weekdayAll"`
	Ordinals             map[string]int    `json:"ordinals"`
	// OrdinalArticles, OrdinalOf, OfMonthWords and OrdinalsBeforeWeekday serve the
	// ordinal weekdays (quick-add-nth-weekday D4).
	OrdinalArticles       []string       `json:"ordinalArticles"`
	OrdinalOf             []string       `json:"ordinalOf"`
	OfMonthWords          []string       `json:"ofMonthWords"`
	OrdinalsBeforeWeekday map[string]int `json:"ordinalsBeforeWeekday"`
	AndWords              []string       `json:"andWords"`
	AfterCompl            []string       `json:"afterCompletion"`
	UntilWords            []string       `json:"untilWords"`
	TimesWords            struct {
		Before []string `json:"before"`
		After  []string `json:"after"`
	} `json:"timesWords"`
	// EveryOther and EveryOtherAround read "every other" before a unit or a
	// weekday, or around it (French "un vendredi sur deux"), and MonthTextBefore
	// keeps a month name alone as text after "from", "since", "of", "for"
	// (quick-add-month-and-every-other D2, D3).
	EveryOther       []string `json:"everyOther"`
	EveryOtherAround struct {
		Before []string `json:"before"`
		After  []string `json:"after"`
	} `json:"everyOtherAround"`
	MonthTextBefore []string `json:"monthTextBefore"`
	// WeekOnWords, RepeatWords and StartWords surround a recurrence phrase
	// (quick-add-weekday-recurrence D1, D3, D4): "every 2 weeks on Saturday",
	// "and repeat every Monday", "every day starting tomorrow".
	WeekOnWords []string `json:"weekOnWords"`
	// Latvian ordinal intervals and weekdays directly after a week interval.
	DottedIntervalCounts   bool `json:"dottedIntervalCounts"`
	DottedClockMeridiem    bool `json:"dottedClockMeridiem"`
	BareWeekdaysAfterWeeks bool `json:"bareWeekdaysAfterWeeks"`
	// CardinalMonthDays marks languages where recurring day-of-month rules use bare cardinals
	// ("chaque 15", "todo dia 15"); MonthDayAfter lists trailing day words ("15-го числа", "15. datumā").
	CardinalMonthDays bool     `json:"cardinalMonthDays"`
	MonthDayAfter     []string `json:"monthDayAfter"`
	recurringOfMonth  []string
	RepeatWords       []string `json:"repeatWords"`
	StartWords        []string `json:"startWords"`
	RemindWords       []string `json:"remindWords"`
	BeforeWords       []string `json:"beforeWords"`
	AfterWords        []string `json:"afterWords"`
	DueTimeWords      []string `json:"dueTimeWords"`
}

// MonthVocab holds a month's full names and abbreviations.
type MonthVocab struct {
	Names []string `json:"names"`
	Abbr  []string `json:"abbr"`
}

// Units holds unit words.
type Units struct {
	Minute []string `json:"minute"`
	Hour   []string `json:"hour"`
	Day    []string `json:"day"`
	Week   []string `json:"week"`
	Month  []string `json:"month"`
	Year   []string `json:"year"`
}

// Vocabularies are the bundled languages, keyed by primary subtag.
var Vocabularies = func() map[string]*Vocab {
	var m map[string]*Vocab
	if err := json.Unmarshal(vocabJSON, &m); err != nil {
		panic("quickadd: vocab.json: " + err.Error())
	}
	for _, v := range m {
		initRecurringOfMonth(v)
	}
	return m
}()

// initRecurringOfMonth populates v.recurringOfMonth with entries of OfMonthWords
// that contain one of v.Every as whole words ("of every month", "de chaque mois").
func initRecurringOfMonth(v *Vocab) {
	everyWords := make([][]string, 0, len(v.Every))
	for _, p := range v.Every {
		if w := strings.Fields(p); len(w) > 0 {
			everyWords = append(everyWords, w)
		}
	}
	for _, p := range v.OfMonthWords {
		words := strings.Fields(p)
		for _, ew := range everyWords {
			if containsWords(words, ew) {
				v.recurringOfMonth = append(v.recurringOfMonth, p)
				break
			}
		}
	}
}

func containsWords(haystack, needle []string) bool {
	if len(needle) == 0 || len(needle) > len(haystack) {
		return false
	}
	for i := 0; i+len(needle) <= len(haystack); i++ {
		if slices.Equal(haystack[i:i+len(needle)], needle) {
			return true
		}
	}
	return false
}

// Bundled lists the bundled language codes in the web app's order.
var Bundled = []string{"en", "de", "fr", "it", "es", "pt", "nl", "tr", "pl", "ru", "lv", "ca", "sv", "da", "uk"}

// ActiveLanguages reduces preferred tags ("de-CH", "ja") to bundled codes in
// order, always ending with English.
func ActiveLanguages(preferred []string) []string {
	var out []string
	for _, tag := range preferred {
		code := strings.ToLower(tag)
		if i := strings.IndexAny(code, "-_"); i >= 0 {
			code = code[:i]
		}
		if _, ok := Vocabularies[code]; ok && !contains(out, code) {
			out = append(out, code)
		}
	}
	if !contains(out, "en") {
		out = append(out, "en")
	}
	return out
}

func vocabsFor(languages []string) []*Vocab {
	var out []*Vocab
	for _, c := range ActiveLanguages(languages) {
		out = append(out, Vocabularies[c])
	}
	return out
}

func contains(list []string, s string) bool {
	return slices.Contains(list, s)
}
