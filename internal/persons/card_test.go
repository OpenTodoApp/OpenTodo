package persons

import (
	"encoding/json"
	"maps"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

const appleCard = "BEGIN:VCARD\r\nVERSION:3.0\r\nPRODID:-//Apple Inc.//iPhone OS 26.1//EN\r\nN:Rossi Bianchi;Maria;;Dott.;\r\nFN:Dott. Maria Rossi Bianchi\r\n" +
	"ORG:Studio Rossi;\r\nTITLE:Notary\r\nEMAIL;type=INTERNET;type=HOME;type=pref:maria@example.org\r\nTEL;type=IPHONE;type=CELL;type=VOICE;type=pref:+39 333 1234567\r\n" +
	"item1.ADR;type=HOME;type=pref:;;Via Roma 1;Torino;TO;10121;Italia\r\nitem1.X-ABADR:it\r\nitem2.X-ABDATE;type=pref:2010-05-05\r\nitem2.X-ABLabel:_$!<Anniversary>!$_\r\n" +
	"NOTE:Allergic to nuts\r\nBDAY:1986-01-05\r\nPHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQ\r\n SkZJRg==\r\nX-IMAGETYPE:PHOTO\r\nX-SOCIALPROFILE;type=mastodon:https://example.social/@maria\r\nUID:ABCD-1\r\nREV:2026-12-28T10:00:00Z\r\nEND:VCARD\r\n"

func written(t *testing.T, p opsync.Entity, text string) (opsync.Entity, map[string]json.RawMessage) {
	t.Helper()
	c, card, ok := ReadCard(text)
	if !ok {
		t.Fatalf("not read: %s", text)
	}
	card.Name = "ABCD-1.vcf"
	patch, err := WriteCard(p, c, card)
	if err != nil {
		t.Fatal(err)
	}
	out := opsync.Entity{"id": raw("p1")}
	maps.Copy(out, p)
	maps.Copy(out, patch)
	return out, patch
}

func has(t *testing.T, card string, lines ...string) {
	t.Helper()
	card = strings.ReplaceAll(card, "\r\n ", "")
	for _, l := range lines {
		if !strings.Contains(card, l+"\r\n") {
			t.Errorf("no %q in\n%s", l, card)
		}
	}
}

func TestCardComesBackAsItWasSent(t *testing.T) {
	p, _ := written(t, nil, appleCard)
	if p.String("name") != "Dott. Maria Rossi Bianchi" || p.String("about") != "Notary, Studio Rossi" || p.String("remember") != "Allergic to nuts" || len(Ways(p)) != 3 {
		t.Fatalf("person %v", p)
	}
	c := CardOf(p)
	if c.File("p1") != "ABCD-1.vcf" || c.UID != "ABCD-1" {
		t.Fatalf("names %+v", c)
	}
	card := c.Vcard(p)
	has(t, card, "UID:ABCD-1", "ORG:Studio Rossi;", "TEL;type=IPHONE;type=CELL;type=VOICE;type=pref:+39 333 1234567", "item1.ADR;type=HOME;type=pref:;;Via Roma 1;Torino;TO;10121;Italia",
		"item1.X-ABADR:it", "item2.X-ABDATE;type=pref:2010-05-05", "item2.X-ABLabel:_$!<Anniversary>!$_", "BDAY:1986-01-05", "X-SOCIALPROFILE;type=mastodon:https://example.social/@maria", "NOTE:Allergic to nuts")
	if strings.Contains(card, "PHOTO") || strings.Count(card, "BDAY") != 1 || strings.Count(card, "TEL") != 1 {
		t.Errorf("card\n%s", card)
	}
	// What was served, sent back, changes nothing about them.
	_, patch := written(t, p, card)
	delete(patch, "card")
	if len(patch) != 0 {
		t.Errorf("an unchanged card wrote %v", patch)
	}
}

func TestCardAfterEditsHere(t *testing.T) {
	p, _ := written(t, nil, appleCard)
	p["name"], p["remember"] = raw("Maria Rossi"), raw("Hates phone calls")
	p["ways"] = raw([]opsync.PersonWay{{Kind: "email", Label: "work", Value: "maria@studio.example"}, Ways(p)[1]})
	p["dates"] = raw([]opsync.PersonDate{{Kind: "birthday", Date: "1986-01-06"}, {Kind: "other", Label: "Wedding", Date: "2010-05-05"}})
	card := CardOf(p).Vcard(p)
	has(t, card, "FN:Maria Rossi", "N:Rossi;Maria;;;", "EMAIL;TYPE=WORK:maria@studio.example", "BDAY:1986-01-06", "item1.X-ABDATE;type=pref:2010-05-05")
	for _, gone := range []string{"maria@example.org", "Via Roma", "X-ABADR", "1986-01-05", "Hates"} {
		if strings.Contains(card, gone) {
			t.Errorf("%q still in\n%s", gone, card)
		}
	}
	// The birthday goes on the phone: the other days stay.
	next, _ := written(t, p, strings.Replace(card, "BDAY:1986-01-06\r\n", "", 1))
	if d := Dates(next); len(d) != 1 || d[0].Label != "Wedding" {
		t.Errorf("dates %v", d)
	}
	if next.String("remember") != "Hates phone calls\n\nAllergic to nuts" {
		t.Errorf("remember %q", next.String("remember"))
	}
}

func TestCardOfSomebodyWhoDied(t *testing.T) {
	p, _ := written(t, nil, appleCard)
	p["died_on"] = raw("2026")
	card := CardOf(p).Vcard(p)
	if strings.Contains(card, "BDAY") {
		t.Errorf("birthday in\n%s", card)
	}
	if _, patch := written(t, p, card); patch["dates"] != nil {
		t.Errorf("the birthday was removed: %s", patch["dates"])
	}
}

func TestCardRefused(t *testing.T) {
	for _, text := range []string{"", "hello", "BEGIN:VCARD\nVERSION:3.0\nEND:VCARD", "BEGIN:VCARD\nFN:Family\nX-ADDRESSBOOKSERVER-KIND:group\nEND:VCARD", "BEGIN:VCARD\nFN:A\nEND:VCARD\nBEGIN:VCARD\nFN:B\nEND:VCARD"} {
		if _, _, ok := ReadCard(text); ok {
			t.Errorf("read %q", text)
		}
	}
}

// The field is the user's to write over the API: no line of it breaks out of the card.
func TestCardLinesAreOneLineEach(t *testing.T) {
	p := opsync.Entity{"id": raw("p1"), "name": raw("Eve"), "card": raw(Card{Lines: []string{"X-A:1\r\nEND:VCARD\r\nBEGIN:VCARD", "FN:Mallory", "nonsense", "X-B:2"}}.Text())}
	card := CardOf(p).Vcard(p)
	if strings.Count(card, "VCARD") != 2 || strings.Contains(card, "Mallory") || strings.Contains(card, "nonsense") {
		t.Errorf("card\n%s", card)
	}
	has(t, card, "X-B:2", "UID:p1")
}

func FuzzCard(f *testing.F) {
	f.Add(appleCard)
	f.Add("BEGIN:VCARD\nFN:A\nitem1.TEL:1\nitem1.X-ABLabel:x\nTEL:1\nBDAY:--0105\nEND:VCARD")
	f.Fuzz(func(t *testing.T, text string) {
		c, card, ok := ReadCard(text)
		if !ok {
			return
		}
		patch, err := WriteCard(nil, c, card)
		if err != nil {
			return
		}
		p := opsync.Entity(patch)
		p["id"] = raw("p1")
		if p.String("name") == "" {
			t.Skip()
		}
		again, back, ok := ReadCard(CardOf(p).Vcard(p))
		if !ok {
			t.Fatalf("not read back: %q", CardOf(p).Vcard(p))
		}
		next, err := WriteCard(p, again, back)
		delete(next, "card")
		if err != nil || len(next) != 0 {
			t.Fatalf("changed by a round trip: %s %v\n%q", next, err, CardOf(p).Vcard(p))
		}
	})
}

// A card somebody wrote by hand, with a name past the bound, ends no merge badly.
func TestMergeCardsBound(t *testing.T) {
	long := Card{Name: strings.Repeat("x", opsync.MaxPersonCard)}
	other := Card{Lines: []string{"TITLE:Cook"}}
	if got := mergeCards(opsync.Entity{"card": raw(long.Text())}, opsync.Entity{"card": raw(other.Text())}); strings.Contains(got, "Cook") {
		t.Fatal("a line past the bound was kept")
	}
	if got := mergeCards(opsync.Entity{"card": raw("not a card")}, opsync.Entity{"card": raw(other.Text())}); !strings.Contains(got, "Cook") {
		t.Fatalf("card %q", got)
	}
}
