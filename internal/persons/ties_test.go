package persons

import (
	"encoding/json"
	"maps"
	"os"
	"reflect"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The vectors web/src/lib/ties.test.ts reads too (people-orbit D1).
func TestTiesVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/persons.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Ties struct {
			People, Rows []opsync.Entity
			Of           map[string][][]string
		}
	}
	if err := json.Unmarshal(data, &file); err != nil || len(file.Ties.Of) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	b := New(file.Ties.People, nil)
	for id, want := range file.Ties.Of {
		got := [][]string{}
		for _, tie := range b.Ties(file.Ties.Rows, id) {
			got = append(got, []string{tie.Person.String("id"), tie.Kind})
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("%s: %v, want %v", id, got, want)
		}
	}
}

func TestPlanTie(t *testing.T) {
	b := New([]opsync.Entity{{"id": raw("a"), "name": raw("Ada")}, {"id": raw("b"), "name": raw("Ben")}}, nil)
	first := b.PlanTie(nil, "a", "b", "parent", 1)
	if len(first) != 1 || first[0].ID != TieID("b", "a") {
		t.Fatalf("tie = %v", first)
	}
	row := opsync.Entity(first[0].Patch)
	row["id"] = raw(first[0].ID)
	rows := []opsync.Entity{row}
	if again := b.PlanTie(rows, "b", "a", "child", 2); again != nil {
		t.Errorf("the same from the other side = %v", again)
	}
	if off := b.PlanTie(rows, "b", "a", "", 2); len(off) != 1 || string(off[0].Patch["deleted_at"]) != "2" {
		t.Errorf("untie = %v", off)
	}
	if none := b.PlanTie(nil, "a", "b", "", 2); none != nil {
		t.Errorf("nothing to untie = %v", none)
	}
}

// A tie that is only changed says nothing about being made, so an undo brings the
// earlier one back; a known word is known whatever its case.
func TestPlanTieChange(t *testing.T) {
	b := New([]opsync.Entity{{"id": raw("a"), "name": raw("A")}, {"id": raw("b"), "name": raw("B")}}, nil)
	made := b.PlanTie(nil, "a", "b", " Parent ", 1)
	if len(made) != 1 || string(made[0].Patch["kind"]) != `"parent"` || made[0].Patch["created_at"] == nil {
		t.Fatalf("made = %v", made)
	}
	row := opsync.Entity{"id": raw(made[0].ID)}
	maps.Copy(row, made[0].Patch)
	if got := b.PlanTie([]opsync.Entity{row}, "a", "b", "friend", 2); len(got) != 1 || got[0].Patch["created_at"] != nil {
		t.Fatalf("changed = %v", got)
	}
	if got := b.PlanTie([]opsync.Entity{row}, "b", "a", "CHILD", 2); got != nil {
		t.Fatalf("the same from the other side = %v", got)
	}
}
