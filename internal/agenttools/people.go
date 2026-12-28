package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The people a user keeps (OpenSpec change people, design D8). They are other
// people's data, so the tools exist only while the user's own switch is on,
// never for an agent account or an encrypted one, and a person marked private
// is in no answer: asking for one reads as asking for nobody.

// DeniedPeople is the code of a call for people the user has not allowed.
const DeniedPeople = "people_not_allowed"

// peopleTools need Caller.SeesPeople, beside the write gate for the writes.
var peopleTools = map[string]bool{
	"list_people": true, "get_person": true, "create_person": true, "update_person": true, "link_task_to_person": true,
	"list_moments": true, "create_moment": true,
}

// SeesPeople reports whether the people tools are offered to this caller.
func (c Caller) SeesPeople() bool {
	return c.UserAllowsPeople && !c.IsAgentAccount && !c.Encrypted
}

func peopleRefused(c Caller, name string) *ToolError {
	switch {
	case !peopleTools[name] || c.SeesPeople():
		return nil
	case c.Encrypted:
		return toolErr(DeniedPeople, "this account uses end-to-end encryption: its people are readable only on the user's devices")
	}
	return toolErr(DeniedPeople, "the user has not let AI apps see their people (Settings → AI → AI apps)")
}

const personNote = " People have no account and are never contacted by OpenTodo."

func personProps(extra map[string]any) map[string]any {
	way := object([]string{"kind", "value"}, map[string]any{
		"kind":  map[string]any{"type": "string", "enum": opsync.PersonWayKinds},
		"label": map[string]any{"type": "string", "maxLength": opsync.MaxPersonWayLabel, "description": "Such as mobile, home or work."},
		"value": map[string]any{"type": "string", "minLength": 1, "maxLength": opsync.MaxPersonWayValue},
	})
	out := map[string]any{
		"name":     map[string]any{"type": "string", "minLength": 1, "maxLength": opsync.MaxPersonName, "description": "The person's name."},
		"nickname": map[string]any{"type": "string", "maxLength": opsync.MaxPersonName, "description": "Another name the user calls them by; empty clears it."},
		"ways":     map[string]any{"type": "array", "maxItems": opsync.MaxPersonWays, "items": way, "description": "Every way to reach them; replaces the whole list."},
		"about":    map[string]any{"type": "string", "maxLength": maxPersonText, "description": "Who they are, in a line or two."},
		"remember": map[string]any{"type": "string", "maxLength": maxPersonText, "description": "What to remember about them, one thing a line."},
		"pinned":   map[string]any{"type": "boolean", "description": "At the top of People."},
	}
	maps.Copy(out, extra)
	return out
}

const maxPersonText = 10_000

var personIDProp = map[string]any{"type": "string", "description": "Person id (see list_people)."}

var personContent = []string{"name", "nickname", "ways", "about", "remember"}

func init() {
	register(tool{
		def: readDef("list_people", "List people",
			"List the people the user keeps, by name, with how many open tasks they wait on each for, want to talk about with them and have to do about them."+personNote,
			object(nil, map[string]any{
				"query": map[string]any{"type": "string", "maxLength": 200, "description": "Only people whose name or nickname holds these words, whatever their case."},
			})),
		read: (*Registry).listPeople,
	})
	register(tool{
		def: readDef("get_person", "Get a person",
			"Get one person: how to reach them, what they are about, what to remember, and the open tasks with them in three groups: waiting (the user waits on them), talk (to bring up when they next speak) and about (everything else)."+personNote,
			object([]string{"id"}, map[string]any{"id": personIDProp, "timezone": timezoneProp})),
		read: (*Registry).getPerson,
	})
	register(tool{def: func(Caller) Definition {
		return writeDef("create_person", "Add a person", "Add a person to the ones the user keeps. When one with the same name exists, its id is returned and nothing changes."+personNote,
			object([]string{"name"}, personProps(map[string]any{"client_request_id": requestIDProp})), false, false, personContent, true)
	}, plan: (*Registry).planCreatePerson})
	register(tool{def: func(Caller) Definition {
		return writeDef("update_person", "Update a person", "Change what is kept about a person; what is not given stays."+personNote,
			object([]string{"id"}, personProps(map[string]any{"id": personIDProp})), false, true, personContent, false)
	}, plan: (*Registry).planUpdatePerson})
	register(tool{def: func(Caller) Definition {
		return writeDef("link_task_to_person", "Link a task to a person",
			"Put a task in a person's group, or take it off them. waiting makes the task wait on them, which also removes its assignees; talk and about leave the task as it is."+personNote,
			object([]string{"task_id", "person_id", "group"}, map[string]any{
				"task_id": map[string]any{"type": "string", "description": "Task id."}, "person_id": personIDProp,
				"group": map[string]any{"type": "string", "enum": []string{"waiting", "talk", "about", "none"}, "description": "none takes the task off the person."},
			}), false, true, nil, false)
	}, plan: (*Registry).planLinkPerson})
}

type personText struct {
	Name     string            `json:"name"`
	Nickname string            `json:"nickname,omitempty"`
	Ways     []json.RawMessage `json:"ways,omitempty"`
	About    string            `json:"about,omitempty"`
	Remember string            `json:"remember,omitempty"`
}

type personOut struct {
	ID        string         `json:"id"`
	Untrusted personText     `json:"untrusted_text"`
	Pinned    bool           `json:"pinned"`
	Open      map[string]int `json:"open_tasks"`
}

func personRow(p opsync.Entity, open persons.Open, whole bool) personOut {
	out := personOut{ID: p.String("id"), Pinned: p.Bool("pinned"), Open: map[string]int{},
		Untrusted: personText{Name: p.String("name"), Nickname: p.String("nickname")}}
	for _, role := range persons.Roles {
		out.Open[string(role)] = len(open[role])
	}
	if whole {
		_ = json.Unmarshal(p["ways"], &out.Untrusted.Ways)
		out.Untrusted.About, out.Untrusted.Remember = p.String("about"), p.String("remember")
	}
	return out
}

// PeopleOn reports whether the user has the People space on: with it off, an
// allowed assistant sees no people either.
func (r *Registry) PeopleOn(ctx context.Context, userID string) bool {
	prefs, err := r.get(ctx, userID, "user_prefs", "me")
	return err == nil && prefs != nil && prefs.String("people") == "on"
}

// book reads the user's people and links, private ones included, so that a name
// a private person shares with another stays nobody's.
func (r *Registry) book(ctx context.Context, userID string) (*persons.Book, error) {
	people, err := r.sync.List(ctx, userID, "person", false)
	if err != nil {
		return nil, err
	}
	links, err := r.sync.List(ctx, userID, "person_link", false)
	if err != nil {
		return nil, err
	}
	return persons.New(people, links), nil
}

// undoShown reports whether an assistant may still undo a write on a person or
// on a link to one: the switch is on, and the person is neither hidden nor
// deleted. Everything else is not its concern.
func undoShown(c Caller, b *persons.Book, entity string, cur opsync.Entity) bool {
	id := cur.String("id")
	switch entity {
	case "person_link":
		id = cur.String("person_id")
	case "person", "moment":
	default:
		return true
	}
	if !c.SeesPeople() {
		return false
	}
	if entity == "moment" {
		return momentShown(b, cur)
	}
	_, err := shown(b, id)
	return err == nil
}

// shown is a person an assistant may see, or not_found.
func shown(b *persons.Book, id string) (opsync.Entity, error) {
	p := b.Person(id)
	if p == nil || p.Bool("private") {
		return nil, notFound("person", []string{id})
	}
	return p, nil
}

func (r *Registry) listPeople(ctx context.Context, userID string, a args) (map[string]any, error) {
	query, err := a.str("query")
	if err != nil {
		return nil, err
	}
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	open := b.Open(snap.tasks)
	q := strings.ToLower(strings.TrimSpace(query))
	out := []personOut{}
	for _, p := range b.People {
		if p.Bool("private") || !strings.Contains(strings.ToLower(p.String("name")+"\n"+p.String("nickname")), q) {
			continue
		}
		out = append(out, personRow(p, open[p.String("id")], false))
	}
	total := len(out)
	if total > MaxItems {
		out = out[:MaxItems]
	}
	return map[string]any{"people": out, "total": total, "server_time": r.serverTime()}, nil
}

func (r *Registry) getPerson(ctx context.Context, userID string, a args) (map[string]any, error) {
	id, err := a.str("id")
	if err != nil {
		return nil, err
	}
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	p, err := shown(b, id)
	if err != nil {
		return nil, err
	}
	out, open, err := r.openWith(ctx, userID, b, id, a)
	if err != nil {
		return nil, err
	}
	out["person"] = personRow(p, open, true)
	return out, nil
}

// openWith renders the open tasks with one person, by group.
func (r *Registry) openWith(ctx context.Context, userID string, b *persons.Book, id string, a args) (map[string]any, persons.Open, error) {
	loc, err := a.location()
	if err != nil {
		return nil, nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	today := r.now().In(loc).Format("2006-01-02")
	open := b.Open(snap.tasks)[id]
	groups := map[string][]taskOut{}
	for _, role := range persons.Roles {
		groups[string(role)] = []taskOut{}
		for _, t := range open[role] {
			groups[string(role)] = append(groups[string(role)], snap.render(t, loc, today, false))
		}
	}
	return map[string]any{"open_tasks": groups, "timezone": loc.String(), "today": today, "server_time": r.serverTime()}, open, nil
}

// personPatch reads the fields a call gives, as they are stored.
func (a args) personPatch() (map[string]json.RawMessage, error) {
	patch := map[string]json.RawMessage{}
	for field, limit := range map[string]int{"name": opsync.MaxPersonName, "nickname": opsync.MaxPersonName, "about": maxPersonText, "remember": maxPersonText} {
		v, has, err := a.text(field, false, limit)
		if err != nil {
			return nil, err
		}
		if has {
			patch[field] = raw(strings.TrimSpace(v))
		}
	}
	if a.present("pinned") {
		v, err := a.boolean("pinned")
		if err != nil {
			return nil, err
		}
		patch["pinned"] = raw(v)
	}
	if a.present("ways") {
		var ways []opsync.PersonWay
		if json.Unmarshal(a["ways"], &ways) != nil || ways == nil {
			return nil, argErr("ways: must be a list of {kind, label, value}")
		}
		patch["ways"] = raw(ways)
	}
	return patch, checkPatch("", "person", "person", patch)
}

func (r *Registry) planCreatePerson(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", append([]string{"pinned", "client_request_id"}, personContent...)...); err != nil {
		return Plan{}, err
	}
	name, _, err := a.text("name", true, opsync.MaxPersonName)
	if err != nil {
		return Plan{}, err
	}
	patch, err := a.personPatch()
	if err != nil {
		return Plan{}, err
	}
	seed, err := a.requestID(c)
	if err != nil {
		return Plan{}, err
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	id := entityID(seed, 0)
	for _, p := range b.People {
		if !p.Bool("private") && (p.String("id") == id || strings.EqualFold(strings.TrimSpace(p.String("name")), strings.TrimSpace(name))) {
			return Plan{Result: result("create_person", []map[string]any{{"id": p.String("id"), "status": "exists"}}, 0)}, nil
		}
	}
	// A retry must not write to the person its first call made, once the user
	// deleted or hid them.
	if seed != "" {
		all, err := r.sync.List(ctx, c.UserID, "person", true)
		if err != nil {
			return Plan{}, err
		}
		if slices.ContainsFunc(all, func(p opsync.Entity) bool { return p.String("id") == id }) {
			return Plan{}, toolErr("not_found", "the person this client_request_id made is no longer visible to you; nothing was changed")
		}
	}
	now := stamp()
	patch["position"], patch["created_at"], patch["deleted_at"] = raw(now), raw(now), nullRaw
	return Plan{Result: result("create_person", []map[string]any{{"id": id, "status": "created"}}, 1), Count: 1,
		Changes: ChangeSet{{Entity: "person", EntityID: id, Create: true, Patch: patch, opSeed: seed}}}, nil
}

func (r *Registry) planUpdatePerson(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", append([]string{"id", "pinned"}, personContent...)...); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	patch, err := a.personPatch()
	if err != nil {
		return Plan{}, err
	}
	if len(patch) == 0 {
		return Plan{}, argErr("nothing to change: give name, nickname, ways, about, remember or pinned")
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	p, err := shown(b, id)
	if err != nil {
		return Plan{}, err
	}
	for f, v := range patch {
		if opsync.SameJSON(p[f], v) {
			delete(patch, f)
		}
	}
	if len(patch) == 0 {
		return Plan{Result: result("update_person", []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	return Plan{Result: result("update_person", []map[string]any{{"id": id, "status": "updated"}}, 1), Count: 1,
		Changes: ChangeSet{{Entity: "person", EntityID: id, Patch: patch, Base: base(p, patch)}}}, nil
}

func (r *Registry) planLinkPerson(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "task_id", "person_id", "group"); err != nil {
		return Plan{}, err
	}
	task, err := a.str("task_id")
	if err != nil {
		return Plan{}, err
	}
	person, err := a.str("person_id")
	if err != nil {
		return Plan{}, err
	}
	group, err := a.str("group")
	if err != nil {
		return Plan{}, err
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	if _, err := shown(b, person); err != nil {
		return Plan{}, err
	}
	return r.planLink(ctx, c, b, task, person, group)
}

// planLink puts a task in a person's group (none: off them), as the app does.
func (r *Registry) planLink(ctx context.Context, c Caller, b *persons.Book, taskID, person, group string) (Plan, error) {
	role := persons.Role(group)
	switch role {
	case persons.Waiting, persons.Talk, persons.About:
	case "none":
		role = ""
	default:
		return Plan{}, argErr("group: must be waiting, talk, about or none")
	}
	snap, err := r.load(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	tasks, err := snap.lookupTasks([]string{taskID})
	if err != nil {
		return Plan{}, err
	}
	if role == persons.Waiting && (c.Encrypted || e2ee.IsCiphertext(b.Person(person).String("name"))) {
		return Plan{}, toolErr("encryption_enabled", "with end-to-end encryption only the user's devices can write whom a task waits on")
	}
	if role == persons.Waiting && len(stringList(tasks[0], "rotation")) > 0 {
		return Plan{}, toolErr("invalid", "a task that takes turns among members waits on nobody outside")
	}
	stored := map[string]opsync.Entity{}
	if links, err := r.sync.List(ctx, c.UserID, "person_link", true); err != nil {
		return Plan{}, err
	} else {
		for _, l := range links {
			stored[l.String("id")] = l
		}
	}
	var cs ChangeSet
	for _, w := range b.Plan(tasks[0], person, role, r.userDay(ctx, c.UserID), stamp()) {
		cur := stored[w.ID]
		if w.Entity == "task" {
			cur = tasks[0]
			fields := make([]string, 0, len(w.Patch))
			for f := range w.Patch {
				fields = append(fields, f)
			}
			if err := snap.checkTaskRoles(tasks, fields...); err != nil {
				return Plan{}, err
			}
		}
		cs = append(cs, Change{Entity: w.Entity, EntityID: w.ID, Create: cur == nil, Patch: w.Patch, Base: base(cur, w.Patch)})
	}
	n := min(len(cs), 1)
	status := "linked"
	if role == "" {
		status = "unlinked"
	}
	if n == 0 {
		status = "unchanged"
	}
	return Plan{Result: result("link_task_to_person", []map[string]any{{"task_id": taskID, "person_id": person, "status": status}}, n), Changes: cs, Count: n}, nil
}

// PersonTasks is GET /api/v1/people/{id}/tasks: the user's own request, so
// neither a private person nor a project kept away from assistants is hidden.
func (r *Registry) PersonTasks(ctx context.Context, userID, id, timezone string) (map[string]any, error) {
	direct := *r
	direct.exclusions = nil
	b, err := direct.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	if b.Person(id) == nil {
		return nil, notFound("person", []string{id})
	}
	a := args{}
	if timezone != "" {
		a["timezone"] = raw(timezone)
	}
	out, _, err := direct.openWith(ctx, userID, b, id, a)
	return out, err
}

// PlanPersonLink plans PUT and DELETE /api/v1/people/{id}/tasks/{task}.
func (r *Registry) PlanPersonLink(ctx context.Context, userID, person, task, group string, encrypted bool) (ChangeSet, error) {
	direct := *r
	direct.exclusions = nil
	b, err := direct.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	if b.Person(person) == nil {
		return nil, notFound("person", []string{person})
	}
	p, err := direct.planLink(ctx, Caller{UserID: userID, Scope: "full", Encrypted: encrypted}, b, task, person, group)
	return p.Changes, err
}
