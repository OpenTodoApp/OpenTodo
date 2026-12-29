package persons

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// people-vcard D1: the cards web/src/lib/vcardWrite.test.ts writes too.
func TestWriteVcardVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/vcardWrite.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name, Vcard string
		Person      opsync.Entity
	}
	if err := json.Unmarshal(data, &cases); err != nil || len(cases) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	for _, c := range cases {
		if got := WriteVcard(c.Person); got != c.Vcard {
			t.Errorf("%s:\n got %q\nwant %q", c.Name, got, c.Vcard)
		}
	}
}

func FuzzWriteVcard(f *testing.F) {
	f.Add("Ada\nTEL:1", "a;b", "\x00\u2028")
	f.Fuzz(func(t *testing.T, name, label, value string) {
		person, _ := json.Marshal(map[string]any{"id": "p", "name": name, "ways": []opsync.PersonWay{{Kind: "phone", Label: label, Value: value}}})
		var p opsync.Entity
		if err := json.Unmarshal(person, &p); err != nil {
			t.Fatal(err)
		}
		card := WriteVcard(p)
		if got := ReadVcards(card, 5); len(got) > 1 || strings.Count(card, "\r\nTEL")+strings.Count(card, "\r\nitem1.TEL") != 1 {
			t.Fatalf("%q became %+v", card, got)
		}
	})
}
