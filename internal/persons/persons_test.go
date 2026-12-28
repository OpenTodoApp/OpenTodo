package persons

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"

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
			got[id] = map[Role][]string{Waiting: {}, Talk: {}, About: {}}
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
