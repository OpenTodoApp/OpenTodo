package persons

import (
	"encoding/json"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Who is in a calendar event (OpenSpec change people-in-meetings, design D3).

// Guest is somebody a calendar names in an event.
type Guest struct{ Name, Email string }

// emails are the email addresses kept for a person, none for ciphertext.
func emails(p opsync.Entity) []string {
	var ways []struct{ Kind, Value string }
	_ = json.Unmarshal(p["ways"], &ways)
	var out []string
	for _, w := range ways {
		if w.Kind == "email" && key(w.Value) != "" {
			out = append(out, key(w.Value))
		}
	}
	return out
}

// In lists the people in an event, in the order of People: a guest by address,
// else by name; an event without guests by the names in its title. What fits
// two people fits nobody.
func (b *Book) In(title string, guests []Guest) []opsync.Entity {
	in := map[string]bool{}
	if len(guests) == 0 {
		b.named(title, in)
	} else {
		byEmail := map[string]string{}
		for _, p := range b.People {
			id := p.String("id")
			for _, e := range emails(p) {
				if held, taken := byEmail[e]; taken && held != id {
					byEmail[e] = ""
				} else {
					byEmail[e] = id
				}
			}
		}
		for _, g := range guests {
			id := byEmail[key(g.Email)]
			if id == "" {
				id = b.names[key(g.Name)]
			}
			in[id] = true
		}
	}
	var out []opsync.Entity
	for _, p := range b.People {
		if in[p.String("id")] {
			out = append(out, p)
		}
	}
	return out
}

// named marks the people whose name or nickname stands in a title, the longest
// first: "Marco Bianchi" is not also the Marco who has no surname.
func (b *Book) named(title string, in map[string]bool) {
	type found struct{ id, text string }
	var all []found
	for _, p := range b.People {
		id := p.String("id")
		for _, field := range []string{"name", "nickname"} {
			if text := strings.TrimSpace(plain(p, field)); text != "" && hasWords(title, text) {
				all = append(all, found{id, text})
			}
		}
	}
	for _, f := range all {
		longer := slices.ContainsFunc(all, func(o found) bool { return len(o.text) > len(f.text) && hasWords(o.text, f.text) })
		if !longer && b.names[key(f.text)] == f.id {
			in[f.id] = true
		}
	}
}

// hasWords reports whether words stands in text on its own, in the same case.
func hasWords(text, words string) bool {
	part := func(r rune) bool { return unicode.IsLetter(r) || unicode.IsNumber(r) || unicode.IsMark(r) }
	for at := 0; ; {
		i := strings.Index(text[at:], words)
		if i < 0 {
			return false
		}
		start, end := at+i, at+i+len(words)
		before, _ := utf8.DecodeLastRuneInString(text[:start])
		after, _ := utf8.DecodeRuneInString(text[end:])
		if (start == 0 || !part(before)) && (end == len(text) || !part(after)) {
			return true
		}
		_, size := utf8.DecodeRuneInString(text[start:])
		at = start + size
	}
}
