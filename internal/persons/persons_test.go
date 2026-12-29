package persons

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// people D2, D3: the cases web/src/lib/persons.test.ts reads too.
func TestOpenVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/persons.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Cases []struct {
			Name                 string
			People, Links, Tasks []opsync.Entity
			Open                 map[string]map[Role][]string
		}
	}
	if err := json.Unmarshal(data, &file); err != nil || len(file.Cases) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	for _, c := range file.Cases {
		got := map[string]map[Role][]string{}
		for id, open := range New(c.People, c.Links).Open(c.Tasks) {
			got[id] = map[Role][]string{Waiting: {}, Talk: {}, About: {}, Lent: {}, Borrowed: {}}
			for role, tasks := range open {
				for _, task := range tasks {
					got[id][role] = append(got[id][role], task.String("id"))
				}
			}
		}
		if !reflect.DeepEqual(got, c.Open) {
			t.Errorf("%s: %v, want %v", c.Name, got, c.Open)
		}
	}
}

// On an encrypted account no name is compared: a link holds while the task waits.
func TestWaitingForEncrypted(t *testing.T) {
	secret, _ := json.Marshal("enc:v1:abc")
	person := opsync.Entity{"id": json.RawMessage(`"p"`), "name": secret}
	link := opsync.Entity{"id": json.RawMessage(`"l"`), "person_id": json.RawMessage(`"p"`), "task_id": json.RawMessage(`"t"`), "role": json.RawMessage(`"waiting"`), "name": secret}
	b := New([]opsync.Entity{person}, []opsync.Entity{link})
	if got := b.WaitingFor(opsync.Entity{"id": json.RawMessage(`"t"`), "waiting_on": secret}); got != "p" {
		t.Fatalf("linked = %q", got)
	}
	if got := b.WaitingFor(opsync.Entity{"id": json.RawMessage(`"other"`), "waiting_on": secret}); got != "" {
		t.Fatalf("not linked = %q", got)
	}
}

// people-in-meetings D3: who is in an event, the cases persons.test.ts reads too.
func TestMeetingVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/persons.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Meetings struct {
			People []opsync.Entity
			Cases  []struct {
				Name, Title string
				Guests      []Guest
				In          []string
			}
		}
	}
	if err := json.Unmarshal(data, &file); err != nil || len(file.Meetings.Cases) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	book := New(file.Meetings.People, nil)
	for _, c := range file.Meetings.Cases {
		got := []string{}
		for _, p := range book.In(c.Title, c.Guests) {
			got = append(got, p.String("id"))
		}
		if !reflect.DeepEqual(got, c.In) {
			t.Errorf("%s: %v, want %v", c.Name, got, c.In)
		}
	}
}

// people-in-touch D2: who is due and which day comes next, the cases touch.test.ts reads too.
func TestTouchVectors(t *testing.T) {
	data, err := os.ReadFile("../../web/src/lib/persons.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Touch struct {
			Today   string
			Circles []opsync.Entity
			Cases   []struct {
				Name   string
				People []opsync.Entity
				Due    [][]any
			}
			Dates []struct {
				Name, Today string
				Dates       json.RawMessage
				Next        [][]any
			}
		}
	}
	if err := json.Unmarshal(data, &file); err != nil || len(file.Touch.Cases) == 0 || len(file.Touch.Dates) == 0 {
		t.Fatalf("vectors: %v", err)
	}
	for _, c := range file.Touch.Cases {
		got := [][]any{}
		for _, d := range HearFrom(c.People, Circles(file.Touch.Circles), file.Touch.Today, time.UTC) {
			got = append(got, []any{d.Person.String("id"), float64(d.Days), d.Every})
		}
		if !reflect.DeepEqual(got, c.Due) {
			t.Errorf("%s: %v, want %v", c.Name, got, c.Due)
		}
	}
	for _, c := range file.Touch.Dates {
		got := [][]any{}
		for _, n := range NextDates(opsync.Entity{"dates": c.Dates}, c.Today) {
			got = append(got, []any{n.Kind, n.On, float64(n.In), float64(n.Years)})
		}
		if !reflect.DeepEqual(got, c.Next) {
			t.Errorf("%s: %v, want %v", c.Name, got, c.Next)
		}
	}
}
