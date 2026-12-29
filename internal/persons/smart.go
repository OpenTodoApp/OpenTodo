package persons

import (
	"encoding/json"
	"math"
	"slices"
	"strings"
	"time"
	"unicode"

	"golang.org/x/text/unicode/norm"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Circles that fill themselves (OpenSpec change people-smart, design D1): the
// twin of web/src/lib/smartCircles.ts.

// Rule is the conditions of a circle; all of those it has must hold.
type Rule struct {
	// Circle is the id of a circle whose people were chosen.
	Circle string `json:"circle,omitempty"`
	Place  string `json:"place,omitempty"`
	// Quiet is for how many days they were not in touch.
	Quiet int `json:"quiet,omitempty"`
	// Open is a Role, or OpenAny.
	Open string `json:"open,omitempty"`
	// Birthday is at most how many days away their birthday is.
	Birthday *int `json:"birthday,omitempty"`
}

// OpenAny is the condition that anything at all is open with somebody.
const OpenAny = "any"

// Smart reports whether a circle fills itself.
func Smart(circle opsync.Entity) bool { return circle.String("rule") != "" }

// Text is the rule as a circle holds it, "" without a condition.
func (r Rule) Text() string {
	if r == (Rule{}) {
		return ""
	}
	return string(raw(r))
}

// RuleOf is the conditions of a circle; ok is false when it has none, or one
// this version does not know.
func RuleOf(circle opsync.Entity) (r Rule, ok bool) {
	var said map[string]any
	if json.Unmarshal([]byte(circle.String("rule")), &said) != nil || len(said) == 0 {
		return Rule{}, false
	}
	for k, v := range said {
		text, _ := v.(string)
		n, whole := v.(float64)
		whole = whole && n == math.Trunc(n) && math.Abs(n) <= math.MaxInt32
		switch {
		case k == "circle" && strings.TrimSpace(text) != "":
			r.Circle = text
		case k == "place" && strings.TrimSpace(text) != "":
			r.Place = text
		case k == "quiet" && whole && n >= 1:
			r.Quiet = int(n)
		case k == "open" && (text == OpenAny || slices.Contains(Roles, Role(text))):
			r.Open = text
		case k == "birthday" && whole && n >= 0:
			days := int(n)
			r.Birthday = &days
		default:
			return Rule{}, false
		}
	}
	return r, true
}

// placeKey is a place as it is compared: without case, accents or double spaces.
func placeKey(s string) string {
	bare := strings.Map(func(c rune) rune {
		if unicode.Is(unicode.M, c) {
			return -1
		}
		return c
	}, norm.NFD.String(s))
	return strings.ToLower(strings.Join(strings.Fields(bare), " "))
}

// Around is what the conditions are held against, beside the person.
type Around struct {
	// Circles are live (Circles).
	Circles []opsync.Entity
	// Open is what is open with a person; asked last, and only for a rule that needs it.
	Open  func(person string) (Open, error)
	Today string
	// Zone is the user's, for the day someone was added.
	Zone *time.Location
}

// Members are the people of a circle: those chosen, or those its rule finds,
// nobody archived or dead among them.
func (a Around) Members(circle opsync.Entity, people []opsync.Entity) ([]opsync.Entity, error) {
	var out []opsync.Entity
	rule, ok := RuleOf(circle)
	for _, p := range people {
		in := InCircle(p, circle)
		if Smart(circle) {
			var err error
			if in = ok && a.meets(p, rule); in && rule.Open != "" {
				if in, err = a.has(p.String("id"), rule.Open); err != nil {
					return nil, err
				}
			}
		}
		if in {
			out = append(out, p)
		}
	}
	return out, nil
}

// meets holds every condition but Open against a person.
func (a Around) meets(p opsync.Entity, r Rule) bool {
	if Away(p) {
		return false
	}
	if r.Circle != "" && !slices.ContainsFunc(a.Circles, func(c opsync.Entity) bool { return c.String("id") == r.Circle && InCircle(p, c) }) {
		return false
	}
	if r.Place != "" && placeKey(p.String("lives_in")) != placeKey(r.Place) {
		return false
	}
	if days, _, ok := since(p, a.Today, a.Zone); r.Quiet > 0 && (!ok || days < r.Quiet) {
		return false
	}
	return r.Birthday == nil || slices.ContainsFunc(NextDates(p, a.Today), func(n Next) bool { return n.Kind == "birthday" && n.In <= *r.Birthday })
}

func (a Around) has(person, what string) (bool, error) {
	open, err := a.Open(person)
	if what == OpenAny {
		return open.Count() > 0, err
	}
	return len(open[Role(what)]) > 0, err
}
