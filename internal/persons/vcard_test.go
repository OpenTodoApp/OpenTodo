package persons

import (
	"encoding/json"
	"os"
	"reflect"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// people-address-book D4: the cases web/src/lib/vcard.test.ts reads too.
func TestVcardVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/vcard.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name, Vcard string
		People      []Contact
	}
	if err := json.Unmarshal(data, &cases); err != nil || len(cases) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	for _, c := range cases {
		if got := ReadVcards(c.Vcard, 100); len(got)+len(c.People) > 0 && !reflect.DeepEqual(got, c.People) {
			t.Errorf("%s:\n got %+v\nwant %+v", c.Name, got, c.People)
		}
	}
}

func TestReadVcardsLimit(t *testing.T) {
	if n := len(ReadVcards(strings.Repeat("BEGIN:VCARD\nFN:Ada\nEND:VCARD\n", 9), 4)); n != 4 {
		t.Fatalf("%d people, want 4", n)
	}
}

func TestStorable(t *testing.T) {
	c := Contact{Name: "Ada\x00 Love\nlace", Remember: "tea\n\x1bcake"}
	for range 40 {
		c.Ways = append(c.Ways, opsync.PersonWay{Kind: "email", Label: strings.Repeat("l", 90), Value: "ada@example.org"})
	}
	got := c.Storable()
	if got.Name != "Ada Love lace" || got.Remember != "tea\ncake" || len(got.Ways) != 1 || len(got.Ways[0].Label) != opsync.MaxPersonWayLabel {
		t.Fatalf("%+v", got)
	}
}

func TestAlreadySaved(t *testing.T) {
	way := func(kind, value string) []opsync.PersonWay { return []opsync.PersonWay{{Kind: kind, Value: value}} }
	is := AlreadySaved([]Contact{{Name: "Ada", Ways: way("phone", "+44 20-1")}})
	if !is(Contact{Name: "ada", Ways: way("phone", "44201")}) || is(Contact{Name: "Bo", Ways: way("phone", "44201")}) || is(Contact{Name: "Ada"}) {
		t.Fatal("wrong people recognised")
	}
}

func FuzzReadVcards(f *testing.F) {
	f.Add("BEGIN:VCARD\nFN;ENCODING=QUOTED-PRINTABLE:=4=\n1\nADR:;\\\nEND:VCARD")
	f.Fuzz(func(t *testing.T, text string) {
		for _, c := range ReadVcards(text, 50) {
			raw, _ := json.Marshal(c.Storable().Ways)
			if len(raw) == 0 {
				t.Fatal("no ways")
			}
		}
	})
}
