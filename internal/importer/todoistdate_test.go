package importer

import (
	"encoding/json"
	"os"
	"regexp"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	"github.com/OpenTodoApp/opentodo/internal/recurrence/recurrence10"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Shared vectors for Todoist's localised date strings (named-importers D7).
func TestTodoistDateVectors(t *testing.T) {
	raw, err := os.ReadFile("testdata/todoist_dates.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Lang, Text, Ref, Date, Time, Rule string
		Error                             bool
	}
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	langs := map[string]bool{}
	for _, c := range cases {
		langs[c.Lang] = true
		ref, _ := time.Parse("2006-01-02", c.Ref)
		due, rule, err := todoistDate(c.Text, c.Lang, ref)
		switch {
		case c.Error:
			if err == nil {
				t.Errorf("%s %q: want an error, got %+v %q", c.Lang, c.Text, due, rule)
			}
		case err != nil:
			t.Errorf("%s %q: %v", c.Lang, c.Text, err)
		case c.Rule != "":
			if rule != c.Rule {
				t.Errorf("%s %q: rule %q, want %q", c.Lang, c.Text, rule, c.Rule)
			} else if err := recurrence10.Check(recurrence.Compatible(rule, ""), ""); err != nil {
				t.Errorf("%s %q: stored rule not read by 1.0: %v", c.Lang, c.Text, err)
			}
		default:
			if due == nil || due.Date != c.Date || due.Time != c.Time {
				t.Errorf("%s %q: due %+v, want %s %s", c.Lang, c.Text, due, c.Date, c.Time)
			}
		}
	}
	for _, l := range []string{"en", "de", "fr", "it", "es", "pt", "nl", "zh"} {
		if !langs[l] {
			t.Errorf("no vector for %s", l)
		}
	}
}

// A language's words only count in that language: the Dutch ordinals and
// connectors must not be read in another language's recurring phrase.
func TestRecurringWordsStayInTheirLanguage(t *testing.T) {
	fr := nlpVocabs["fr"]
	for _, s := range []string{"chaque 1e lundi", "chaque laatste vendredi"} {
		if rule, ok := fr.recurring("fr", s); ok {
			t.Errorf("fr %q = %q, want not understood", s, rule)
		}
	}
	nl := nlpVocabs["nl"]
	for _, s := range []string{"elke 1e zondag", "elke laatste vrijdag"} {
		if _, ok := nl.recurring("nl", s); !ok {
			t.Errorf("nl %q is not understood", s)
		}
	}
}

// A Chinese date or rule read from a user's export never panics, and a date it
// accepts is always a real YYYY-MM-DD with an HH:MM time or none.
func FuzzTodoistDateChinese(f *testing.F) {
	for _, s := range []string{"明天 15:00", "2026年11月21日 下午3点", "每月最后一个周五", "周一、三、五", "99999999年1月1日", "十十十十月", "下午99:99"} {
		f.Add(s)
	}
	ref := time.Date(2026, 11, 17, 9, 0, 0, 0, time.UTC)
	f.Fuzz(func(t *testing.T, s string) {
		d, _, err := todoistDate(s, "zh", ref)
		if err != nil || d == nil {
			return
		}
		if _, perr := time.Parse("2006-01-02", d.Date); perr != nil || (d.Time != "" && !regexp.MustCompile(`^\d{2}:\d{2}$`).MatchString(d.Time)) {
			t.Fatalf("%q gave %+v", s, d)
		}
	})
}

// Weekday names are read with their letters folded like the vocabulary, so a
// Polish "środa" or a Turkish "Çarşamba" is Wednesday.
func TestTodoistWeekdayFolded(t *testing.T) {
	for lang, words := range map[string][]string{
		"pl": {"środa", "Środę", "piątek", "poniedziałek"},
		"tr": {"Çarşamba", "perşembe"},
	} {
		for _, w := range words {
			if _, ok := nlpVocabs[lang].weekday(textutil.FoldWord(w)); !ok {
				t.Errorf("%s %q: not read as a weekday", lang, w)
			}
		}
	}
}

// Yearly rules on a fixed day (#3738) become "every year" from the next such
// day, in the CSV and in the token import (whose due date Todoist sends).
func TestTodoistYearlyOnAFixedDay(t *testing.T) {
	ref := time.Date(2026, 12, 27, 0, 0, 0, 0, time.UTC)
	for _, s := range []string{"every August 1", "every 1st August", "Every August 1st", "every year on August 1", "every 1 August", "every year on 1 August", "FREQ=YEARLY;BYMONTH=8;BYMONTHDAY=1"} {
		due, rule, err := todoistDate(s, "en", ref)
		if err != nil || rule != "every year" || due == nil || due.Date != "2027-08-01" {
			t.Errorf("%q: %+v %q %v", s, due, rule, err)
		}
	}
	if due, _, _ := todoistDate("every December 31", "en", ref); due == nil || due.Date != "2026-12-31" {
		t.Errorf("this year's day: %+v", due)
	}
	if due, _, _ := todoistDate("every February 29", "en", ref); due == nil || due.Date != "2028-02-29" {
		t.Errorf("leap day: %+v", due)
	}
	for _, s := range []string{"every monday 9", "every February 30", "FREQ=YEARLY;INTERVAL=2;BYMONTH=8;BYMONTHDAY=1"} {
		if _, rule, _ := todoistDate(s, "en", ref); rule == "every year" {
			t.Errorf("%q read as yearly", s)
		}
	}
	if r, err := parseRecurrence("every September 20", "2027-09-20"); err != nil || r != "every year" {
		t.Errorf("token import: %q %v", r, err)
	}
	if r, err := parseRecurrence("every 2 fridays", "2027-01-08"); err != nil || r != "every 2 weeks on friday" {
		t.Errorf("token import weekdays: %q %v", r, err)
	}
}

// The rest of #3738: a rule keeps its time and starts on its first date, "starting"
// gives the start, "every!" counts from completion, and "every 3 months on the 15th"
// becomes every 3 months from the next 15th.
func TestTodoistRuleTimeStartAndCompletion(t *testing.T) {
	ref := time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC) // a Thursday
	for _, c := range []struct{ in, rule, date, clock string }{
		{"every day at 11:00 am ending Dec 29 2027", "every day until 2027-12-29", "2026-12-31", "11:00"},
		{"Every 2 Fridays at 11:30am", "every 2 weeks on friday", "2027-01-01", "11:30"},
		{"every monday at 9pm", "every monday", "2027-01-04", "21:00"},
		{"every weekday at 12am", "every weekday", "2026-12-31", "00:00"},
		{"every 2 weeks starting Jan 5", "every 2 weeks", "2027-01-05", ""},
		{"every! 3 days", "every 3 days after completion", "", ""},
		{"every 3 months on the 15th", "every 3 months", "2027-01-15", ""},
		{"every month on the 2nd", "every 2nd", "", ""},
		{"every 4 weeks", "every 4 weeks", "", ""},
	} {
		due, rule, err := todoistDate(c.in, "en", ref)
		date, clock := "", ""
		if due != nil {
			date, clock = due.Date, due.Time
		}
		if err != nil || rule != c.rule || date != c.date || clock != c.clock {
			t.Errorf("%q: rule %q due %q %q err %v; want %q %q %q", c.in, rule, date, clock, err, c.rule, c.date, c.clock)
		}
	}
	// The token import has the due date: only the rule's words count.
	for in, want := range map[string]string{"every 3 months on the 15th": "every 3 months", "every day at 11:30 starting Jan 5": "every day", "every! 2 weeks at 9am": "every 2 weeks after completion"} {
		if r, err := parseRecurrence(in, "2027-01-15"); err != nil || r != want {
			t.Errorf("token import %q: %q %v", in, r, err)
		}
	}
	// "every!" where the grammar has no completion form keeps the rule as it is.
	if _, rule, _ := todoistDate("every! monday", "en", ref); rule != "every monday" {
		t.Errorf("every! monday: %q", rule)
	}
}
