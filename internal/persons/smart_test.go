package persons

import (
	"encoding/json"
	"os"
	"slices"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// people-smart D1: who a rule finds, the cases smartCircles.test.ts reads too.
func TestSmartVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/persons.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Smart struct {
			Today           string
			Circles, People []opsync.Entity
			Open            map[string]Role
			Cases           []struct {
				Name string
				Rule json.RawMessage
				In   []string
			}
		}
	}
	if err := json.Unmarshal(data, &file); err != nil || len(file.Smart.Cases) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	around := Around{Circles: Circles(file.Smart.Circles), Today: file.Smart.Today, Zone: time.UTC, Open: func(id string) (Open, error) {
		return Open{file.Smart.Open[id]: {opsync.Entity{}}}, nil
	}}
	for _, c := range file.Smart.Cases {
		circle := opsync.Entity{"id": raw("x"), "rule": raw(string(c.Rule))}
		people, err := around.Members(circle, file.Smart.People)
		got := []string{}
		for _, p := range people {
			got = append(got, p.String("id"))
		}
		if err != nil || !slices.Equal(got, c.In) {
			t.Errorf("%s: %v, want %v (%v)", c.Name, got, c.In, err)
		}
		if r, ok := RuleOf(circle); ok {
			if again, _ := RuleOf(opsync.Entity{"rule": raw(r.Text())}); again.Text() != r.Text() {
				t.Errorf("%s: %q reads back as %q", c.Name, r.Text(), again.Text())
			}
		}
	}
}
