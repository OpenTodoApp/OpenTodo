package persons

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

// people-update: the cases web/src/lib/contactChanges.test.ts reads too.
func TestContactsHere(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/contactChanges.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name                    string
		People, Contacts, After []Contact
		Here                    []*struct {
			At      int
			ByName  bool `json:"by_name"`
			Changes []Change
		}
	}
	if err := json.Unmarshal(data, &cases); err != nil || len(cases) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	for _, c := range cases {
		after := append([]Contact{}, c.People...)
		for i, got := range ContactsHere(c.People, c.Contacts) {
			want := Here{At: -1}
			if h := c.Here[i]; h != nil {
				want = Here{h.At, h.ByName, h.Changes}
			}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("%s, contact %d:\n got %+v\nwant %+v", c.Name, i, got, want)
			}
			if got.At >= 0 {
				after[got.At] = after[got.At].With(got.Changes)
			}
		}
		if !reflect.DeepEqual(after, c.After) {
			t.Errorf("%s:\n got %+v\nwant %+v", c.Name, after, c.After)
		}
	}
}
