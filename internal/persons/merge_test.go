package persons

import (
	"encoding/json"
	"fmt"
	"maps"
	"os"
	"reflect"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The vectors web/src/lib/peopleMerge.test.ts reads too (people-merge D1, D2).
func TestMergeVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/persons.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Same struct {
			People []opsync.Entity
			Pairs  [][2]string
		}
		Merge []struct {
			Name        string
			Keep, Other opsync.Entity
			Out         map[string]any
		}
	}
	if err := json.Unmarshal(data, &file); err != nil || len(file.Same.Pairs) == 0 || len(file.Merge) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	var pairs [][2]string
	for _, p := range New(file.Same.People, nil).MaybeSame() {
		pairs = append(pairs, [2]string{p[0].String("id"), p[1].String("id")})
	}
	if !reflect.DeepEqual(pairs, file.Same.Pairs) {
		t.Errorf("pairs %v, want %v", pairs, file.Same.Pairs)
	}
	for _, c := range file.Merge {
		got, err := Merged(c.Keep, c.Other)
		if c.Out == nil {
			if err == nil {
				t.Errorf("%s: merged", c.Name)
			}
			continue
		}
		enc, _ := json.Marshal(got)
		var back map[string]any
		if json.Unmarshal(enc, &back); !reflect.DeepEqual(back, c.Out) {
			t.Errorf("%s:\n got %v\nwant %v", c.Name, back, c.Out)
		}
	}
}

func ent(kv ...any) opsync.Entity {
	e := opsync.Entity{}
	for i := 0; i < len(kv); i += 2 {
		e[kv[i].(string)] = raw(kv[i+1])
	}
	return e
}

// The tasks and ties of the one merged go to the one kept; what is there stays.
func TestPlanMerge(t *testing.T) {
	people := []opsync.Entity{ent("id", "a", "name", "Marta Ferri"), ent("id", "b", "name", "Marta F."), ent("id", "c", "name", "Luca"), ent("id", "d", "name", "Rosa")}
	l := func(id, person, task string, role Role, name string) opsync.Entity {
		return ent("id", id, "person_id", person, "task_id", task, "role", role, "name", name, "created_at", 1)
	}
	b := New(people, []opsync.Entity{l("l1", "b", "talk", Talk, ""), l("l2", "b", "both", About, ""), l("l3", "a", "both", Talk, "")})
	tasks := []opsync.Entity{ent("id", "wait", "waiting_on", "marta f."), ent("id", "talk"), ent("id", "both"), ent("id", "else")}
	ties := []opsync.Entity{
		ent("id", "t1", "person_id", "b", "other_id", "c", "kind", "parent"),
		ent("id", "t2", "person_id", "a", "other_id", "b", "kind", "friend"),
		ent("id", "t3", "person_id", "b", "other_id", "d", "kind", "friend"),
		ent("id", "t4", "person_id", "d", "other_id", "a", "kind", "sibling"),
	}
	writes, err := b.PlanMerge(tasks, ties, nil, "a", "b", 9)
	if err != nil {
		t.Fatal(err)
	}
	next := New(apply(people, "person", writes), apply(b.rows(), "person_link", writes))
	open := next.Open(tasks)["a"]
	if len(next.People) != 3 || len(open[Waiting]) != 1 || len(open[Talk]) != 2 || len(open[About]) != 0 {
		t.Errorf("people %d, open %v", len(next.People), open)
	}
	if got := next.Now("b"); got.String("id") != "a" || got.String("nickname") != "Marta F." {
		t.Errorf("b leads to %v", got)
	}
	kinds := map[string]string{}
	for _, x := range next.Ties(apply(ties, "person_tie", writes), "a") {
		kinds[x.Person.String("id")] = x.Kind
	}
	if want := map[string]string{"c": "parent", "d": "sibling"}; !reflect.DeepEqual(kinds, want) {
		t.Errorf("ties %v, want %v", kinds, want)
	}
}

func (b *Book) rows() []opsync.Entity {
	var out []opsync.Entity
	for task, ls := range b.links {
		for _, l := range ls {
			out = append(out, ent("id", l.id, "person_id", l.person, "task_id", task, "role", l.role, "name", l.name, "created_at", l.created))
		}
	}
	return out
}

func apply(rows []opsync.Entity, entity string, writes []Write) []opsync.Entity {
	byID := map[string]opsync.Entity{}
	var order []string
	for _, r := range rows {
		c := opsync.Entity{}
		maps.Copy(c, r)
		byID[r.String("id")] = c
		order = append(order, r.String("id"))
	}
	for _, w := range writes {
		if w.Entity != entity {
			continue
		}
		if byID[w.ID] == nil {
			byID[w.ID] = ent("id", w.ID)
			order = append(order, w.ID)
		}
		maps.Copy(byID[w.ID], w.Patch)
	}
	out := make([]opsync.Entity, 0, len(order))
	for _, id := range order {
		out = append(out, byID[id])
	}
	return out
}

// One name repeated is not every person with every other.
func TestMaybeSameIsBounded(t *testing.T) {
	var people []opsync.Entity
	for i := range 200 {
		people = append(people, opsync.Entity{"id": raw(fmt.Sprintf("p%03d", i)), "name": raw("Anna Rossi")})
	}
	if n := len(New(people, nil).MaybeSame()); n != maxPairs {
		t.Fatalf("pairs = %d", n)
	}
}
