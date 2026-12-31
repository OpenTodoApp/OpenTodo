package persons

import (
	"cmp"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

const (
	// MaxCard bounds the lines kept of a card, maxCardLine one of them.
	MaxCard     = 16_384
	maxCardLine = 2_000
	// MaxCardName bounds the names a contacts app gave a card.
	MaxCardName = 200
)

// Card is what a contacts app sent of a person (OpenSpec change people-on-phone,
// D3): the names it gave the card and its lines, so that what OpenTodo has no
// place for goes back to the app.
type Card struct {
	Name  string   `json:"name"`
	UID   string   `json:"uid"`
	Lines []string `json:"lines"`
}

// CardOf is a person's card, the zero one for somebody no app has written.
func CardOf(p opsync.Entity) Card {
	var c Card
	_ = json.Unmarshal([]byte(plain(p, "card")), &c)
	return c
}

// Text is the card as the person's field holds it.
func (c Card) Text() string {
	var b strings.Builder
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false) // as the web app writes it when it merges two people
	_ = enc.Encode(c)
	return strings.TrimSuffix(b.String(), "\n")
}

// File is the name the person's card is served under.
func (c Card) File(id string) string { return cmp.Or(c.Name, id+".vcf") }

// cardOwn are the properties written anew each time, or never kept.
var cardOwn = map[string]bool{"BEGIN": true, "END": true, "VERSION": true, "PRODID": true, "REV": true, "UID": true, "FN": true, "NICKNAME": true, "KIND": true, "X-ADDRESSBOOKSERVER-KIND": true}

// kept reports whether a line may go back to the app as it came. Pictures are
// not kept, and neither is an encoding that version 3.0 does not have.
func kept(line string, p vcardProp) bool {
	return !cardOwn[p.name] && !strings.HasPrefix(p.name, "X-IMAGE") && len(line) <= maxCardLine &&
		!vcardPrintable.MatchString(line) && strings.IndexFunc(line, func(r rune) bool { return r < ' ' && r != '\t' || r == 0x7f }) < 0
}

// ReadCard reads the one person a contacts app wrote: the contact, the UID it
// gave and the lines to keep. ok is false for a group, a card without a name, and
// anything but one card.
func ReadCard(text string) (contact Contact, card Card, ok bool) {
	// One replacement for each run of bytes that are no text, in the contact as in
	// the lines kept, so that a note reads back as it was written.
	text = strings.ToValidUTF8(text, "\uFFFD")
	found := ReadVcards(text, 2)
	if len(found) != 1 {
		return Contact{}, Card{}, false
	}
	size := 0
	for line := range vcardLines(strings.TrimPrefix(text, "\uFEFF")) {
		p, good := parseVcardLine(line)
		if !good {
			continue
		}
		if p.name == "UID" && card.UID == "" {
			card.UID = cutRunes(oneLine(strings.Map(dropControl, unescapeVcard(p.value))), MaxCardName)
		}
		if kept(line, p) && size+len(line) <= MaxCard {
			card.Lines, size = append(card.Lines, line), size+len(line)
		}
	}
	for len(card.Lines) > 0 && len(card.Text()) > opsync.MaxPersonCard {
		card.Lines = card.Lines[:len(card.Lines)-1]
	}
	return found[0].Storable(), card, true
}

// mergeCards is the card of keep once other is part of it (people-merge D2): its
// own names, and the lines of both that fit. The groups of other's lines get a
// letter, so that no label of one card lands on a line of the other.
func mergeCards(keep, other opsync.Entity) string {
	from := CardOf(other).Lines
	if len(from) == 0 {
		return keep.String("card")
	}
	c := CardOf(keep)
	for _, line := range from {
		if at := strings.IndexAny(line, ".:;"); at > 0 && line[at] == '.' {
			line = "m" + line
		}
		if !slices.Contains(c.Lines, line) {
			c.Lines = append(c.Lines, line)
		}
	}
	for len(c.Lines) > 0 && len(c.Text()) > opsync.MaxPersonCard {
		c.Lines = c.Lines[:len(c.Lines)-1]
	}
	return c.Text()
}

// Vcard is a person as the contacts app gets them: WriteVcard, with each line
// the app sent that still says what OpenTodo holds in place of the one it would
// write, and the lines OpenTodo has no place for.
func (c Card) Vcard(p opsync.Entity) string {
	props := make([]vcardProp, len(c.Lines))
	labels := map[string]string{}
	for i, line := range c.Lines {
		// The field is the user's to write: a line that could not have been read is none.
		if p, ok := parseVcardLine(line); ok && kept(line, p) {
			props[i] = p
		}
		if props[i].name == "X-ABLABEL" && props[i].group != "" {
			labels[props[i].group] = labelOf(props[i].value)
		}
	}
	ways, day := slices.Clone(Ways(p)), Birthday(p)
	gone := map[string]bool{}
	own, said := map[int]bool{}, map[int]bool{}
	name := false
	for i, x := range props {
		same := x.name != ""
		switch {
		case vcardKinds[x.name] != "":
			at := -1
			if w := (Contact{Ways: waysOf(props[i:i+1], labels)}).Storable().Ways; len(w) == 1 {
				at = slices.Index(ways, w[0])
			}
			if same = at >= 0; same {
				ways, said[i] = slices.Delete(ways, at, at+1), true
			}
		case x.name == "N":
			same = !name && oneLine(nameOf(x.value)) == oneLine(p.String("name"))
			name, said[i] = name || same, same
		case x.name == "BDAY":
			d := birthday(props[i : i+1])
			if same = day != nil && len(d) == 1 && d[0].Date == day.Date; same {
				day, said[i] = nil, true
			}
		}
		if !same {
			own[i] = true
			if x.group != "" {
				gone[x.group] = true
			}
		}
	}
	w := vcardWriter{}
	w.head(p, cmp.Or(c.UID, p.String("id")), !name)
	groups := map[string]string{}
	for i, x := range props {
		if own[i] || gone[x.group] && !said[i] {
			continue
		}
		line := c.Lines[i]
		if x.group != "" {
			if groups[x.group] == "" {
				w.item++
				groups[x.group] = fmt.Sprintf("item%d", w.item)
			}
			line = groups[x.group] + line[strings.IndexByte(line, '.'):]
		}
		w.lines = append(w.lines, line)
	}
	w.ways(ways)
	w.birthday(day)
	return w.String()
}

// nameOf reads N, the name in its parts, as the name shown.
func nameOf(value string) string {
	n := append(splitVcard(value, ';'), "", "", "")
	return strings.Join(filled([]string{n[1], n[2], n[0]}), " ")
}

// Birthday is the birthday a card says, nil for none and for somebody who has died.
func Birthday(p opsync.Entity) *opsync.PersonDate {
	for _, d := range Dates(p) {
		if _, _, _, ok := d.Day(); d.Kind == "birthday" && ok && p.String("died_on") == "" {
			return &d
		}
	}
	return nil
}

// ErrFull is a card with more in it than a person holds.
var ErrFull = fmt.Errorf("person: a text would be longer than %d characters", MaxText)

// WriteCard is what an app's card changes about a person, nil for a new one: the
// fields that say something else than before. What the card has no place for, and
// what was not served, is never read as removed.
func WriteCard(p opsync.Entity, c Contact, card Card) (map[string]json.RawMessage, error) {
	patch := map[string]json.RawMessage{}
	set := func(field, value string) {
		if p.String(field) != value {
			patch[field] = raw(value)
		}
	}
	set("name", c.Name)
	set("nickname", c.Nickname)
	if !sameWays(Ways(p), c.Ways) {
		patch["ways"] = raw(c.Ways)
	}
	was := Birthday(p)
	switch {
	case p.String("died_on") != "":
		// It was not served.
	case len(c.Dates) == 1 && (was == nil || was.Date != c.Dates[0].Date), len(c.Dates) == 0 && was != nil:
		dates := slices.DeleteFunc(Dates(p), func(d opsync.PersonDate) bool { return was != nil && d == *was })
		if dates = append(slices.Clone(c.Dates), dates...); len(dates) <= opsync.MaxPersonDates {
			patch["dates"] = raw(dates)
		}
	}
	// A company is written once, a note is added: OpenTodo's own lines stay.
	if c.About != "" && p.String("about") == "" {
		set("about", c.About)
	}
	if was := p.String("remember"); c.Remember != "" && !strings.Contains(was, c.Remember) {
		set("remember", both(was, c.Remember))
	}
	for _, f := range []string{"about", "remember"} {
		var s string
		if v, ok := patch[f]; ok && json.Unmarshal(v, &s) == nil && len([]rune(s)) > MaxText {
			return nil, ErrFull
		}
	}
	set("card", card.Text())
	return patch, nil
}

func sameWays(a, b []opsync.PersonWay) bool {
	if len(a) != len(b) {
		return false
	}
	for _, w := range a {
		if !slices.Contains(b, w) {
			return false
		}
	}
	return true
}

// Readable reports whether the server can read a person's card at all.
func Readable(p opsync.Entity) bool { return !e2ee.IsCiphertext(p.String("name")) }
