package persons

import (
	"slices"
	"strings"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Contacts imported again (OpenSpec change people-update): whose they are (D1)
// and what they say that the saved person does not (D2). The twin of
// web/src/lib/contactChanges.ts: both read contactChanges.vectors.json.

// Change is one thing a contact has that the person has not, or has otherwise.
type Change struct {
	// Field is phone, email, address, link, name, nickname, birthday, about or remember.
	Field string `json:"field"`
	// Label is that of a way to reach them.
	Label string `json:"label"`
	// From is what it takes the place of, "" for what is added.
	From string `json:"from"`
	To   string `json:"to"`
}

// Here is whose a contact is.
type Here struct {
	// At is the place of the person among those saved, -1 for somebody new.
	At int
	// ByName says they are known only by a name nobody else has: it may be another person.
	ByName  bool
	Changes []Change
}

func nameKey(name string) string {
	if k := sorted(nameWords(name)); k != "" {
		return k
	}
	return key(name)
}

func reach(c Contact) []string {
	var out []string
	for _, w := range c.Ways {
		if w.Kind == "phone" || w.Kind == "email" {
			out = append(out, wayKey(w))
		}
	}
	return unique(out, self)
}

func isNickname(p, c Contact) bool { return p.Nickname != "" && nameKey(p.Nickname) == nameKey(c.Name) }

// whose finds the saved person of each contact (D1).
func whose(people, contacts []Contact) []Here {
	out := make([]Here, len(contacts))
	taken := map[int]bool{}
	names, byWay := make([]string, len(people)), map[string][]int{}
	for x, p := range people {
		names[x] = nameKey(p.Name)
		for _, k := range reach(p) {
			byWay[k] = append(byWay[k], x)
		}
	}
	sharing := func(c Contact) []int {
		var at []int
		for _, k := range reach(c) {
			at = append(at, byWay[k]...)
		}
		slices.Sort(at)
		return slices.Compact(at)
	}
	give := func(i, at int, byName bool) { out[i], taken[at] = Here{At: at, ByName: byName}, true }

	left := map[string][]int{}
	for i, c := range contacts {
		out[i].At = -1
		k := nameKey(c.Name)
		at := sharing(c)
		if n := slices.IndexFunc(at, func(x int) bool { return names[x] == k }); n >= 0 {
			give(i, at[n], false)
		} else if k != "" {
			left[k] = append(left[k], i)
		}
	}
	byName := map[string][]int{}
	for x, k := range names {
		if !taken[x] {
			byName[k] = append(byName[k], x)
		}
	}
	for k, of := range left {
		if len(of) == 1 && len(byName[k]) == 1 {
			give(of[0], byName[k][0], true)
		}
	}
	for i, c := range contacts {
		words := nameWords(c.Name)
		if out[i].At >= 0 || len(words) == 0 {
			continue
		}
		fit := slices.DeleteFunc(sharing(c), func(x int) bool {
			saved := nameWords(people[x].Name)
			return !isNickname(people[x], c) && (len(saved) == 0 || !maybe("phone", saved, words))
		})
		if len(fit) == 1 && !taken[fit[0]] {
			give(i, fit[0], false)
		}
	}
	return out
}

// bornOn is the birthday among the days, "" for none.
func bornOn(dates []opsync.PersonDate) string {
	for _, d := range dates {
		if d.Kind == "birthday" {
			return d.Date
		}
	}
	return ""
}

// changesOf is what the contact says that the person does not; known are the
// ways of all their contacts.
func changesOf(p, c Contact, known map[string]bool) []Change {
	out := []Change{}
	say := func(field, from, to, label string) {
		out = append(out, Change{Field: field, Label: label, From: from, To: to})
	}
	if c.Name != p.Name && !isNickname(p, c) {
		say("name", p.Name, c.Name, "")
	}
	if c.Nickname != "" && c.Nickname != p.Nickname {
		say("nickname", p.Nickname, c.Nickname, "")
	}

	kind := func(w opsync.PersonWay) string { return w.Kind + ":" + key(w.Label) }
	seen, gone, fresh := map[string]bool{}, map[string][]string{}, map[string]int{}
	for _, w := range p.Ways {
		seen[wayKey(w)] = true
		if !known[wayKey(w)] {
			gone[kind(w)] = append(gone[kind(w)], w.Value)
		}
	}
	ways := slices.DeleteFunc(unique(c.Storable().Ways, wayKey), func(w opsync.PersonWay) bool { return seen[wayKey(w)] })
	for _, w := range ways {
		fresh[kind(w)]++
	}
	room := opsync.MaxPersonWays - len(p.Ways)
	for _, w := range ways {
		if before := gone[kind(w)]; len(before) == 1 && fresh[kind(w)] == 1 {
			say(w.Kind, before[0], w.Value, w.Label)
		} else if room > 0 {
			room--
			say(w.Kind, "", w.Value, w.Label)
		}
	}

	born, had := bornOn(c.Dates), bornOn(p.Dates)
	if born != "" && born != had && (!strings.HasPrefix(born, "--") || !strings.HasSuffix(had, born[1:])) {
		say("birthday", had, born, "")
	}
	if c.About != "" && !strings.Contains(p.About, c.About) {
		from := p.About
		if strings.Contains(from, "\n") {
			from = ""
		}
		say("about", from, c.About, "")
	}
	if c.Remember != "" && p.Remember == "" {
		say("remember", "", c.Remember, "")
	}
	return out
}

// ContactsHere is whose each contact is, with what changed.
func ContactsHere(people, contacts []Contact) []Here {
	out := whose(people, contacts)
	known := map[int]map[string]bool{}
	for i, h := range out {
		if h.At < 0 {
			continue
		}
		if known[h.At] == nil {
			known[h.At] = map[string]bool{}
		}
		for _, w := range contacts[i].Storable().Ways {
			known[h.At][wayKey(w)] = true
		}
	}
	for i, h := range out {
		if h.At >= 0 {
			out[i].Changes = changesOf(people[h.At], contacts[i], known[h.At])
		}
	}
	return out
}

// With is the person once the changes are taken over.
func (c Contact) With(changes []Change) Contact {
	c.Ways = append([]opsync.PersonWay{}, c.Ways...)
	for _, x := range changes {
		switch x.Field {
		case "name":
			c.Name = x.To
		case "nickname":
			c.Nickname = x.To
		case "remember":
			c.Remember = x.To
		case "about":
			if x.From != "" || c.About == "" {
				c.About = x.To
			} else {
				c.About = cutRunes(c.About+"\n\n"+x.To, MaxText)
			}
		case "birthday":
			rest := slices.DeleteFunc(slices.Clone(c.Dates), func(d opsync.PersonDate) bool { return d.Kind == "birthday" })
			c.Dates = append([]opsync.PersonDate{{Kind: "birthday", Date: x.To}}, rest...)
		default:
			w := opsync.PersonWay{Kind: x.Field, Label: x.Label, Value: x.To}
			at := slices.IndexFunc(c.Ways, func(o opsync.PersonWay) bool { return x.From != "" && o.Kind == x.Field && o.Value == x.From })
			if at < 0 {
				c.Ways = append(c.Ways, w)
			} else {
				c.Ways[at] = w
			}
		}
	}
	return c
}
