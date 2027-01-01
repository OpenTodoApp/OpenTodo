package persons

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// people-history D1 and D2, shared with web/src/lib/personHistory.test.ts. An empty id
// in a case is the line of the last day in touch that has no row.
func TestHistoryVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/persons.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		History struct {
			Rows  []opsync.Entity
			Cases []struct {
				Name    string
				HeardOn string `json:"heard_on"`
				Lines   [][2]string
			}
			Plans []struct {
				Name    string
				HeardOn string `json:"heard_on"`
				Line    *Line
				Remove  string
				Heard   string
				Lines   [][3]string
			}
		}
	}
	if err := json.Unmarshal(data, &v); err != nil {
		t.Fatal(err)
	}
	h := v.History
	if len(h.Cases) == 0 || len(h.Plans) == 0 {
		t.Fatal("no cases")
	}
	for _, c := range h.Cases {
		var got [][2]string
		for _, l := range History(ent("id", "a", "heard_on", c.HeardOn), h.Rows) {
			if l.bare {
				l.ID = ""
			}
			got = append(got, [2]string{l.ID, l.On})
		}
		if !reflect.DeepEqual(got, c.Lines) {
			t.Errorf("%s: %v, want %v", c.Name, got, c.Lines)
		}
	}
	for _, c := range h.Plans {
		p := ent("id", "a", "heard_on", c.HeardOn)
		if c.Remove == "" {
			c.Remove = DayID("a", c.HeardOn)
		}
		writes := PlanNoLine(p, h.Rows, c.Remove, 99)
		if c.Line != nil {
			writes = PlanLine(p, h.Rows, *c.Line, 99)
		}
		after := apply([]opsync.Entity{p}, "person", writes)[0]
		var got [][3]string
		for _, l := range History(after, apply(h.Rows, "person_touch", writes)) {
			got = append(got, [3]string{l.On, l.How, l.What})
		}
		if after.String("heard_on") != c.Heard || !reflect.DeepEqual(got, c.Lines) {
			t.Errorf("%s: %s %v, want %s %v", c.Name, after.String("heard_on"), got, c.Heard, c.Lines)
		}
	}
}

// Two who are one have the days of both, those without a row too.
func TestMergeMovesHistory(t *testing.T) {
	people := []opsync.Entity{ent("id", "a", "name", "Marta", "heard_on", "2026-11-02"), ent("id", "b", "name", "Marta F.", "heard_on", "2026-12-12")}
	touches := []opsync.Entity{ent("id", "r1", "person_id", "b", "on", "2026-12-12", "how", "call", "what", "", "created_at", 1)}
	writes, err := New(people, nil).PlanMerge(nil, nil, touches, "a", "b", 9)
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, l := range History(apply(people, "person", writes)[0], apply(touches, "person_touch", writes)) {
		got = append(got, l.On+l.How)
	}
	if want := []string{"2026-12-12call", "2026-11-02"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("history = %v, want %v", got, want)
	}
}
