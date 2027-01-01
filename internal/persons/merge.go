package persons

import (
	"cmp"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Two saved people who are one (OpenSpec change people-merge): who may be the
// same (D1) and what the one kept holds afterwards (D2). The twin of
// web/src/lib/peopleMerge.ts: both read persons.vectors.json.

const (
	// MaxText is the longest text of a merged person, that of one saved in the app.
	MaxText = 10_000
	// shared is on how many people an address or number may be before it says nothing.
	shared = 4
	// maxPairs is how many pairs are looked for: a list of one name repeated would
	// otherwise be every person with every other.
	maxPairs = 500
)

// ErrTooMuch says two people hold more than one can.
var ErrTooMuch = errors.New("together they hold more than one person can")

// nameWords are the words of a name without case, accents and punctuation.
func nameWords(name string) []string {
	return strings.FieldsFunc(textutil.Fold(name), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) })
}

func sorted(words []string) string { return strings.Join(slices.Sorted(slices.Values(words)), " ") }

func sameName(a, b string) bool { return slices.Equal(nameWords(a), nameWords(b)) }

// phoneKey is a number's last nine digits, so that it is one with and without
// its prefix; "" for what is too short.
func phoneKey(value string) string {
	digits := strings.Map(func(r rune) rune {
		if r < '0' || r > '9' {
			return -1
		}
		return r
	}, value)
	if len(digits) < 7 {
		return ""
	}
	return digits[max(0, len(digits)-9):]
}

func wayKey(w opsync.PersonWay) string {
	if w.Kind == "phone" && phoneKey(w.Value) != "" {
		return "phone:" + phoneKey(w.Value)
	}
	return w.Kind + ":" + key(w.Value)
}

// nearly reports whether two words are one with a letter wrong, missing or too many.
func nearly(one, two string) bool {
	a, b := []rune(one), []rune(two)
	if len(a) > len(b) {
		a, b = b, a
	}
	if len(a) < 4 || len(b)-len(a) > 1 {
		return false
	}
	i := 0
	for i < len(a) && a[i] == b[i] {
		i++
	}
	if len(a) == len(b) {
		return i == len(a) || slices.Equal(a[i+1:], b[i+1:])
	}
	return slices.Equal(a[i:], b[i+1:])
}

func within(a, b []string) bool {
	return !slices.ContainsFunc(a, func(w string) bool { return !slices.Contains(b, w) })
}

// list reads a stored array, empty for ciphertext.
func list[T any](p opsync.Entity, field string) []T {
	var out []T
	_ = json.Unmarshal(p[field], &out)
	return out
}

// MaybeSame are the pairs that may be one person, by name; the one saved first
// comes first in a pair (D1).
func (b *Book) MaybeSame() [][2]opsync.Entity {
	names, at := map[string][]string{}, map[string]int{}
	var order []string
	groups := map[string][]opsync.Entity{}
	put := func(k string, p opsync.Entity) {
		had, ok := groups[k]
		if !ok {
			order = append(order, k)
		}
		if len(had) == 0 || had[len(had)-1].String("id") != p.String("id") {
			groups[k] = append(had, p)
		}
	}
	for i, p := range b.People {
		id, name := p.String("id"), nameWords(plain(p, "name"))
		if len(name) == 0 || p.Bool("archived") {
			continue
		}
		names[id], at[id] = name, i
		put("name:"+sorted(name), p)
		if nick := nameWords(plain(p, "nickname")); len(nick) > 0 {
			put("name:"+sorted(nick), p)
		}
		if len(name) > 1 {
			put("first:"+name[0], p)
		}
		for _, w := range list[opsync.PersonWay](p, "ways") {
			if w.Kind == "email" || w.Kind == "phone" && phoneKey(w.Value) != "" {
				put(wayKey(w), p)
			}
		}
	}
	seen := map[[2]string]bool{}
	var out [][2]opsync.Entity
	for _, k := range order {
		kind, _, _ := strings.Cut(k, ":")
		group := groups[k]
		if (kind == "email" || kind == "phone") && len(group) > shared {
			continue
		}
		for i, p := range group {
			for _, q := range group[i+1:] {
				if len(out) == maxPairs {
					break
				}
				pid, qid := p.String("id"), q.String("id")
				if pair := [2]string{pid, qid}; !seen[pair] && maybe(kind, names[pid], names[qid]) && !distinct(p, q) {
					seen[pair] = true
					if cmp.Or(cmp.Compare(p.Number("created_at"), q.Number("created_at")), cmp.Compare(pid, qid)) < 0 {
						out = append(out, [2]opsync.Entity{p, q})
					} else {
						out = append(out, [2]opsync.Entity{q, p})
					}
				}
			}
		}
	}
	place := func(p [2]opsync.Entity) (int, int) {
		x, y := at[p[0].String("id")], at[p[1].String("id")]
		return min(x, y), max(x, y)
	}
	slices.SortFunc(out, func(p, q [2]opsync.Entity) int {
		a, c := place(p)
		d, e := place(q)
		return cmp.Or(cmp.Compare(a, d), cmp.Compare(c, e))
	})
	return out
}

// maybe reports whether two people of one group may be the same: a number needs
// names that fit, and a shared first name a surname a letter apart.
func maybe(kind string, a, b []string) bool {
	switch kind {
	case "first":
		n := len(a) - 1
		return len(a) == len(b) && slices.Equal(a[:n], b[:n]) && nearly(a[n], b[n])
	case "phone":
		return a[0] == b[0] || within(a, b) || within(b, a)
	}
	return true
}

func distinct(p, q opsync.Entity) bool {
	return slices.Contains(list[string](p, "distinct_ids"), q.String("id")) || slices.Contains(list[string](q, "distinct_ids"), p.String("id"))
}

func both(a, b string) string {
	switch {
	case b == "" || strings.Contains(a, b):
		return a
	case a == "":
		return b
	}
	return a + "\n\n" + b
}

func unique[T any](items []T, key func(T) string) []T {
	seen, out := map[string]bool{}, []T{}
	for _, x := range items {
		if k := key(x); !seen[k] {
			seen[k] = true
			out = append(out, x)
		}
	}
	return out
}

func self(s string) string { return s }

// mergeDates is the days of both. One birthday stays: the same day with its year,
// else the kept person's, and the other is returned.
func mergeDates(a, b []opsync.PersonDate) (dates []opsync.PersonDate, other string) {
	mine, theirs := bornOn(a), bornOn(b)
	stays := cmp.Or(mine, theirs)
	if mine != "" && theirs != "" && mine != theirs {
		same := mine[len(mine)-5:] == theirs[len(theirs)-5:]
		switch {
		case same && strings.HasPrefix(mine, "--"):
			stays = theirs
		case !same || !strings.HasPrefix(theirs, "--"):
			other = theirs
		}
	}
	if stays != "" {
		dates = append(dates, opsync.PersonDate{Kind: "birthday", Date: stays})
	}
	rest := slices.DeleteFunc(slices.Concat(a, b), func(d opsync.PersonDate) bool { return d.Kind == "birthday" })
	return append(append([]opsync.PersonDate{}, dates...), unique(rest, func(d opsync.PersonDate) string { return strings.ToLower(d.Label) + ":" + d.Date })...), other
}

// Merged is what keep holds once other is part of it (D2): nothing of either is
// lost; a photo or cover keep lacks comes from other (person-pictures D4). What has no second place, such as another name or town, is a line of
// what to remember.
func Merged(keep, other opsync.Entity) (map[string]json.RawMessage, error) {
	s := func(p opsync.Entity, f string) string { return p.String(f) }
	nickname := cmp.Or(s(keep, "nickname"), s(other, "nickname"))
	if nickname == "" && !sameName(s(keep, "name"), s(other, "name")) {
		nickname = s(other, "name")
	}
	town := cmp.Or(s(keep, "lives_in"), s(other, "lives_in"))
	zone := s(keep, "timezone")
	if zone == "" && sameName(town, s(other, "lives_in")) {
		zone = s(other, "timezone")
	}
	dates, day := mergeDates(list[opsync.PersonDate](keep, "dates"), list[opsync.PersonDate](other, "dates"))
	var left []string
	for _, x := range []string{s(other, "name"), s(other, "nickname"), s(other, "lives_in"), day} {
		if x != "" && !slices.Contains(left, x) && !slices.ContainsFunc([]string{s(keep, "name"), nickname, town}, func(k string) bool { return sameName(k, x) }) {
			left = append(left, x)
		}
	}
	id, gone := s(keep, "id"), s(other, "id")
	ways := unique(slices.Concat(list[opsync.PersonWay](keep, "ways"), list[opsync.PersonWay](other, "ways")), wayKey)
	details := unique(slices.Concat(list[opsync.PersonDetail](keep, "details"), list[opsync.PersonDetail](other, "details")), func(d opsync.PersonDetail) string { return strings.ToLower(d.Label + "\n" + d.Value) })
	circles := unique(slices.Concat(CircleIDs(keep), CircleIDs(other)), self)
	merged := unique(slices.Concat(list[string](keep, "merged_ids"), []string{gone}, list[string](other, "merged_ids")), self)
	apart := slices.DeleteFunc(unique(slices.Concat(list[string](keep, "distinct_ids"), list[string](other, "distinct_ids")), self), func(x string) bool { return x == id || x == gone })
	about, gifts := both(s(keep, "about"), s(other, "about")), both(s(keep, "gifts"), s(other, "gifts"))
	remember := both(both(s(keep, "remember"), s(other, "remember")), strings.Join(left, " · "))
	if len(ways) > opsync.MaxPersonWays || len(dates) > opsync.MaxPersonDates || len(details) > opsync.MaxPersonDetails || len(circles) > opsync.MaxBlockedBy || len(merged) > opsync.MaxBlockedBy ||
		slices.ContainsFunc([]string{about, gifts, remember}, func(x string) bool { return utf8.RuneCountInString(x) > MaxText }) {
		return nil, ErrTooMuch
	}
	return map[string]json.RawMessage{
		"nickname": raw(nickname), "ways": raw(ways), "about": raw(about), "remember": raw(remember), "gifts": raw(gifts), "dates": raw(dates), "details": raw(details),
		"lives_in": raw(town), "timezone": raw(zone), "circle_ids": raw(circles), "heard_on": raw(later(keep, other, "heard_on")), "quiet_until": raw(later(keep, other, "quiet_until")),
		"pinned": raw(keep.Bool("pinned") || other.Bool("pinned")), "archived": raw(keep.Bool("archived") && other.Bool("archived")), "died_on": raw(cmp.Or(s(keep, "died_on"), s(other, "died_on"))), "card": raw(mergeCards(keep, other)), "photo": raw(cmp.Or(s(keep, "photo"), s(other, "photo"))), "cover": raw(cmp.Or(s(keep, "cover"), s(other, "cover"))), "private": raw(keep.Bool("private") || other.Bool("private")),
		"every": either(keep, other, "every"), "merged_ids": raw(merged), "distinct_ids": raw(apart[max(0, len(apart)-opsync.MaxBlockedBy):]),
	}, nil
}

// later is the later of two days, nil for none.
func later(a, b opsync.Entity, field string) any {
	if day := max(a.String(field), b.String(field)); day != "" {
		return day
	}
	return nil
}

// either is what a holds in a field, else what b does.
func either(a, b opsync.Entity, field string) json.RawMessage {
	for _, p := range []opsync.Entity{a, b} {
		if !opsync.IsNull(p[field]) {
			return p[field]
		}
	}
	return raw(nil)
}

// PlanMerge makes other part of keep: what is kept about them, their tasks and
// their ties and the days in touch. tasks, ties and touches are the user's; now is the time of the write.
func (b *Book) PlanMerge(tasks, ties, touches []opsync.Entity, keep, other string, now int64) ([]Write, error) {
	mine, theirs := b.byID[keep], b.byID[other]
	next, err := Merged(mine, theirs)
	if err != nil {
		return nil, err
	}
	for f, v := range next {
		if string(v) == string(mine[f]) {
			delete(next, f)
		}
	}
	gone := map[string]json.RawMessage{"deleted_at": raw(now)}
	out := []Write{{"person", keep, next}, {"person", other, gone}}
	link := func(task string, role Role, name string) {
		out = append(out, Write{"person_link", ids.NameID("person-link", keep+":"+task), map[string]json.RawMessage{
			"person_id": raw(keep), "task_id": raw(task), "role": raw(role), "name": raw(name), "created_at": raw(now), "deleted_at": raw(nil)}})
	}
	for _, t := range tasks {
		id := t.String("id")
		of := b.Of(t)
		role, is := of[other]
		_, has := of[keep]
		switch {
		case is && role == Waiting:
			link(id, Waiting, t.String("waiting_on"))
		case is && !has:
			link(id, role, "")
		}
		for _, l := range b.links[id] {
			if l.person == other {
				if Role(l.role) == Day {
					link(id, Day, l.name)
				}
				out = append(out, Write{"person_link", l.id, gone})
			}
		}
	}
	return slices.Concat(out, b.moveTies(ties, keep, other, now), moveHistory(mine, theirs, touches, now)), nil
}

// moveTies gives keep what people are to other; a tie keep already has stays.
func (b *Book) moveTies(rows []opsync.Entity, keep, other string, now int64) []Write {
	has := map[string]bool{keep: true}
	for _, t := range b.Ties(rows, keep) {
		has[t.Person.String("id")] = true
	}
	var out []Write
	for _, t := range b.Ties(rows, other) {
		out = append(out, Write{"person_tie", t.ID, map[string]json.RawMessage{"deleted_at": raw(now)}})
		if id := t.Person.String("id"); !has[id] {
			out = append(out, Write{"person_tie", TieID(keep, id), map[string]json.RawMessage{
				"person_id": raw(keep), "other_id": raw(id), "kind": raw(t.Kind), "created_at": raw(now), "deleted_at": raw(nil)}})
		}
	}
	return out
}
