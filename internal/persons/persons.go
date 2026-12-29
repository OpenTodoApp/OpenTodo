// Package persons says what is open with each person a user keeps (OpenSpec
// change people, design D2 and D3). It is the twin of web/src/lib/persons.ts:
// both read persons.vectors.json, so the app, the API and an assistant agree.
package persons

import (
	"cmp"
	"encoding/json"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Role is the group a task is in on a person's page.
type Role string

// The groups, in the order the page shows them.
const (
	Waiting Role = "waiting"
	Talk    Role = "talk"
	About   Role = "about"
	// Something of the user's they have, and something of theirs the user has (people-loans D1).
	Lent     Role = "lent"
	Borrowed Role = "borrowed"
)

// Day links the yearly task of one of a person's days (people-day-reminders D1);
// it is in no group.
const Day Role = "day"

// Roles lists the groups in order.
var Roles = []Role{Waiting, Talk, About, Lent, Borrowed}

// Open is the open tasks with one person, by group.
type Open map[Role][]opsync.Entity

// Count is how many tasks are open in all groups.
func (o Open) Count() int {
	n := 0
	for _, role := range Roles {
		n += len(o[role])
	}
	return n
}

type link struct {
	id, person, role, name string
	created                float64
}

// Book holds a user's people and their links to tasks.
type Book struct {
	People []opsync.Entity
	byID   map[string]opsync.Entity
	names  map[string]string // a name or nickname to its one person, "" when several have it
	links  map[string][]link
}

func key(name string) string { return strings.ToLower(strings.TrimSpace(name)) }

// plain is a field the server can read, "" for ciphertext.
func plain(e opsync.Entity, field string) string {
	if v := e.String(field); !e2ee.IsCiphertext(v) {
		return v
	}
	return ""
}

func dead(e opsync.Entity) bool { return e.Number("deleted_at") != 0 }

// New reads the people and links, deleted ones left out.
func New(people, links []opsync.Entity) *Book {
	b := &Book{byID: map[string]opsync.Entity{}, names: map[string]string{}, links: map[string][]link{}}
	for _, p := range people {
		if dead(p) || p.String("name") == "" {
			continue
		}
		id := p.String("id")
		b.People, b.byID[id] = append(b.People, p), p
		name, nick := key(plain(p, "name")), key(plain(p, "nickname"))
		if name == "" {
			continue
		}
		for _, k := range slices.Compact([]string{name, nick}) {
			if k == "" {
				continue
			}
			if _, taken := b.names[k]; taken {
				b.names[k] = ""
			} else {
				b.names[k] = id
			}
		}
	}
	slices.SortFunc(b.People, func(a, c opsync.Entity) int {
		return cmp.Or(cmp.Compare(key(plain(a, "name")), key(plain(c, "name"))), cmp.Compare(a.String("id"), c.String("id")))
	})
	for _, l := range links {
		task, person := l.String("task_id"), l.String("person_id")
		if dead(l) || task == "" || b.byID[person] == nil {
			continue
		}
		b.links[task] = append(b.links[task], link{l.String("id"), person, l.String("role"), l.String("name"), l.Number("created_at")})
	}
	for _, list := range b.links {
		slices.SortFunc(list, func(a, c link) int { return cmp.Or(cmp.Compare(c.created, a.created), cmp.Compare(a.id, c.id)) })
	}
	return b
}

// Person is a kept person by id, nil when there is none.
func (b *Book) Person(id string) opsync.Entity { return b.byID[id] }

// Now is a kept person by id, or the one they were merged into, where a link made
// before still leads (people-merge D3); nil when there is none.
func (b *Book) Now(id string) opsync.Entity {
	if p := b.byID[id]; p != nil {
		return p
	}
	for _, p := range b.People {
		if slices.Contains(list[string](p, "merged_ids"), id) {
			return p
		}
	}
	return nil
}

// WaitingFor is the person a task waits on: the one picked for the name it
// holds now, else the one person with that name or nickname; "" for nobody or
// several. On an encrypted account the server compares no names: a link made
// for a task that still waits on somebody is taken as it is.
func (b *Book) WaitingFor(task opsync.Entity) string {
	name := task.String("waiting_on")
	if strings.TrimSpace(name) == "" || len(opsync.RowPeople(task)) > 0 {
		return ""
	}
	secret := e2ee.IsCiphertext(name)
	for _, l := range b.links[task.String("id")] {
		if Role(l.role) == Waiting && (secret || e2ee.IsCiphertext(l.name) || key(l.name) == key(name)) {
			return l.person
		}
	}
	if secret {
		return ""
	}
	return b.names[key(name)]
}

// Of is each person a task is linked to, with the group it is in.
func (b *Book) Of(task opsync.Entity) map[string]Role {
	out := map[string]Role{}
	for _, l := range b.links[task.String("id")] {
		if r := Role(l.role); r != Waiting && slices.Contains(Roles, r) {
			out[l.person] = r
		}
	}
	// Waiting says more than a link: a task is in one group of a person.
	if p := b.WaitingFor(task); p != "" {
		out[p] = Waiting
	}
	return out
}

// Open is what is open with each person: the longest wait first, the rest in
// list order.
func (b *Book) Open(tasks []opsync.Entity) map[string]Open {
	out := map[string]Open{}
	for _, t := range tasks {
		if t.Number("completed_at") != 0 || dead(t) {
			continue
		}
		for id, role := range b.Of(t) {
			if out[id] == nil {
				out[id] = Open{}
			}
			out[id][role] = append(out[id][role], t)
		}
	}
	since := func(t opsync.Entity) string { return cmp.Or(t.String("waiting_since"), "9") }
	for _, open := range out {
		for role, list := range open {
			slices.SortFunc(list, func(a, c opsync.Entity) int {
				wait := 0
				if role == Waiting {
					wait = cmp.Compare(since(a), since(c))
				}
				return cmp.Or(wait, cmp.Compare(a.Number("position"), c.Number("position")), cmp.Compare(a.String("id"), c.String("id")))
			})
		}
	}
	return out
}

// Write is one entity write of a plan.
type Write struct {
	Entity, ID string
	Patch      map[string]json.RawMessage
}

func raw(v any) json.RawMessage {
	b, _ := json.Marshal(v)
	return b
}

// Plan puts a task in a person's group, or with "" takes it off them, as the
// app does (web/src/lib/personActions.ts). today is the user's date and now the
// time of the write. held is the name the task waits on.
func (b *Book) Plan(task opsync.Entity, person string, role Role, today string, now int64) []Write {
	id, held := task.String("id"), b.byID[person].String("name")
	mine := ids.NameID("person-link", person+":"+id)
	has := slices.ContainsFunc(b.links[id], func(l link) bool { return l.id == mine })
	was := b.WaitingFor(task)
	var out []Write
	unlink := func(link string) {
		out = append(out, Write{"person_link", link, map[string]json.RawMessage{"deleted_at": raw(now)}})
	}
	switch {
	case role == Waiting:
		since := task.String("waiting_since")
		if since == "" || was != person {
			since = today
		}
		out = append(out, Write{"task", id, map[string]json.RawMessage{
			"assignee_id": raw(nil), "co_assignees": raw([]string{}), "waiting_on": raw(held), "waiting_since": raw(since)}})
		for _, l := range b.links[id] {
			if Role(l.role) == Waiting && l.id != mine {
				unlink(l.id)
			}
		}
	case was == person:
		out = append(out, Write{"task", id, map[string]json.RawMessage{"waiting_on": raw(""), "waiting_since": raw(nil)}})
	}
	if role == "" {
		if has {
			unlink(mine)
		}
		return out
	}
	name := ""
	if role == Waiting {
		name = held
	}
	return append(out, Write{"person_link", mine, map[string]json.RawMessage{
		"person_id": raw(person), "task_id": raw(id), "role": raw(role), "name": raw(name), "created_at": raw(now), "deleted_at": raw(nil)}})
}
