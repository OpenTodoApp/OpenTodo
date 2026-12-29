package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/notelinks"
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
	"list_people": true, "get_person": true, "create_person": true, "update_person": true, "link_task_to_person": true, "tie_people": true, "merge_people": true, "note_in_touch": true,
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
	date := object([]string{"kind", "date"}, map[string]any{
		"kind":  map[string]any{"type": "string", "enum": opsync.PersonDateKinds},
		"label": map[string]any{"type": "string", "maxLength": opsync.MaxPersonWayLabel, "description": "What the day is; required unless it is the birthday."},
		"date":  map[string]any{"type": "string", "pattern": `^(\d{4}|-)-\d{2}-\d{2}$`, "description": "YYYY-MM-DD, or --MM-DD when the year is not known."},
	})
	detail := object([]string{"label", "value"}, map[string]any{
		"label": map[string]any{"type": "string", "minLength": 1, "maxLength": opsync.MaxPersonWayLabel},
		"value": map[string]any{"type": "string", "minLength": 1, "maxLength": opsync.MaxPersonWayValue},
	})
	out := map[string]any{
		"name":     map[string]any{"type": "string", "minLength": 1, "maxLength": opsync.MaxPersonName, "description": "The person's name."},
		"nickname": map[string]any{"type": "string", "maxLength": opsync.MaxPersonName, "description": "Another name the user calls them by; empty clears it."},
		"ways":     map[string]any{"type": "array", "maxItems": opsync.MaxPersonWays, "items": way, "description": "Every way to reach them; replaces the whole list."},
		"about":    map[string]any{"type": "string", "maxLength": maxPersonText, "description": "Who they are, in a line or two."},
		"remember": map[string]any{"type": "string", "maxLength": maxPersonText, "description": "What to remember about them, one thing a line."},
		"dates":    map[string]any{"type": "array", "maxItems": opsync.MaxPersonDates, "items": date, "description": "Days that come round every year; replaces the whole list."},
		"gifts":    map[string]any{"type": "string", "maxLength": maxPersonText, "description": "Gift ideas, one a line."},
		"circle_ids": map[string]any{"type": "array", "maxItems": opsync.MaxBlockedBy, "items": map[string]any{"type": "string"},
			"description": "The circles they are in (see list_people); replaces the whole list."},
		"lives_in": map[string]any{"type": "string", "maxLength": opsync.MaxPersonPlace, "description": "The town they live in, such as Lisbon, Portugal; empty clears it."},
		"timezone": map[string]any{"type": "string", "maxLength": 64, "description": "Their IANA time zone, such as Europe/Lisbon; empty clears it."},
		"details":  map[string]any{"type": "array", "maxItems": opsync.MaxPersonDetails, "items": detail, "description": "The user's own lines about them, such as shoe size; replaces the whole list."},
		"heard_on": map[string]any{"type": []string{"string", "null"}, "description": "The day the user last heard from them, YYYY-MM-DD, not in the future. To say they were in touch, use note_in_touch instead: it keeps the days before."},
		"every_days": map[string]any{"type": []string{"integer", "null"}, "minimum": 0, "maximum": persons.MaxEvery,
			"description": "How often the user wants to hear from them, in days, whatever their circles say: 0 for never, null to go by the shortest rhythm of their circles."},
		"quiet_until": map[string]any{"type": []string{"string", "null"}, "description": "A pause: nothing says it is time to hear from them before this day, YYYY-MM-DD; null ends it."},
		"archived":    map[string]any{"type": "boolean", "description": "Out of the lists, with everything kept; false brings them back."},
		"died_on":     map[string]any{"type": "string", "maxLength": 10, "description": "The day (YYYY-MM-DD) or year they died, yes when it is not known, empty while they live. Their days then stop coming round. Only when the user says so."},
		"pinned":      map[string]any{"type": "boolean", "description": "At the top of People."},
	}
	maps.Copy(out, extra)
	return out
}

// remindProp sets a reminder of one of their days.
var remindProp = object([]string{"days_before"}, map[string]any{
	"label":       map[string]any{"type": "string", "maxLength": opsync.MaxPersonWayLabel, "description": "The label of the day; left out for the birthday."},
	"days_before": map[string]any{"type": "integer", "minimum": 0, "maximum": persons.MaxDaysBefore, "description": "How many days before the day the reminder comes; 0 on the day."},
})

const maxPersonText = 10_000

var personIDProp = map[string]any{"type": "string", "description": "Person id (see list_people)."}

var personContent = []string{"name", "nickname", "ways", "about", "remember", "dates", "gifts", "lives_in", "timezone", "details", "died_on"}

// personPlain are the fields a call may write that are not the user's own words.
var personPlain = []string{"pinned", "circle_ids", "heard_on", "every_days", "quiet_until", "archived"}

func init() {
	register(tool{
		def: readDef("list_people", "List people",
			"List the people the user keeps, by name, with how many open tasks they wait on each for, want to talk about with them and have to do about them; and the circles they are in, each with its rhythm in days (0 for none)."+personNote,
			object(nil, map[string]any{
				"query":        map[string]any{"type": "string", "maxLength": 200, "description": "Only people whose name or nickname holds these words, whatever their case."},
				"to_hear_from": map[string]any{"type": "boolean", "description": "Only the people it is time to hear from, the longest over their rhythm first."},
				"archived":     map[string]any{"type": "boolean", "description": "Only the archived people, who are in no other list."},
				"maybe_same":   map[string]any{"type": "boolean", "description": "Also give maybe_same: the pairs of saved people who may be one and the same."},
			})),
		read: (*Registry).listPeople,
	})
	register(tool{
		def: readDef("get_person", "Get a person",
			"Get one person: how to reach them, what they are about, what to remember, where they live, the user's own details about them, what other people are to them, their circles, the day last heard from, history with the newest days in touch (how and what about, when the user said so), how often to hear from them (every_days, 0 for no rhythm) and any pause (quiet_until), the days that matter (the next one first) and gift ideas, and the open tasks with them in three groups: waiting (the user waits on them), talk (to bring up when they next speak) and about (everything else). linked_from are the notes that link to them; a note links to a person with [name](?person=<id>)."+personNote,
			object([]string{"id"}, map[string]any{"id": personIDProp, "timezone": timezoneProp})),
		readC: (*Registry).getPerson,
	})
	register(tool{def: func(Caller) Definition {
		return writeDef("create_person", "Add a person", "Add a person to the ones the user keeps. When one with the same name exists, its id is returned and nothing changes."+personNote,
			object([]string{"name"}, personProps(map[string]any{"client_request_id": requestIDProp})), false, false, personContent, true)
	}, plan: (*Registry).planCreatePerson})
	register(tool{def: func(Caller) Definition {
		return writeDef("update_person", "Update a person", "Change what is kept about a person; what is not given stays."+personNote,
			object([]string{"id"}, personProps(map[string]any{"id": personIDProp, "remind": remindProp})), false, true, append([]string{"remind"}, personContent...), false)
	}, plan: (*Registry).planUpdatePerson})
	register(tool{def: func(Caller) Definition {
		return writeDef("link_task_to_person", "Link a task to a person",
			"Put a task in a person's group, or take it off them. waiting makes the task wait on them, which also removes its assignees; the others leave the task as it is. lent is something of the user's they have, borrowed something of theirs; completing the task says it is back."+personNote,
			object([]string{"task_id", "person_id", "group"}, map[string]any{
				"task_id": map[string]any{"type": "string", "description": "Task id."}, "person_id": personIDProp,
				"group": map[string]any{"type": "string", "enum": []string{"waiting", "talk", "about", "lent", "borrowed", "none"}, "description": "none takes the task off the person."},
			}), false, true, nil, false)
	}, plan: (*Registry).planLinkPerson})
	register(tool{def: func(Caller) Definition {
		return writeDef("tie_people", "Tie two people",
			"Say what one kept person is to another: other_id is the kind of person_id, such as their parent. Two people have one tie; it is shown on both, each from its own side."+personNote,
			object([]string{"person_id", "other_id", "kind"}, map[string]any{
				"person_id": personIDProp, "other_id": personIDProp,
				"kind": map[string]any{"type": "string", "maxLength": persons.MaxTieKind, "description": "One of " + strings.Join(persons.TieKinds, ", ") + ", or another word; empty takes the tie away."},
			}), false, true, []string{"kind"}, false)
	}, plan: (*Registry).planTiePeople})
	register(tool{def: func(Caller) Definition {
		return writeDef("note_in_touch", "Note a day in touch",
			"Note that the user was in touch with a person: the day, how, and in one line what about. It joins the person's history, and the newest day is when they were last in touch. Only what the user said; nothing is worked out from a calendar or a message."+personNote,
			object([]string{"person_id"}, map[string]any{
				"person_id": personIDProp,
				"on":        map[string]any{"type": "string", "description": "The day, YYYY-MM-DD, not in the future; today when left out."},
				"how":       howProp,
				"what":      map[string]any{"type": "string", "maxLength": persons.MaxWhat, "description": "What it was about, in one line."},
			}), false, true, []string{"what"}, false)
	}, plan: (*Registry).planNoteInTouch})
	register(tool{def: func(Caller) Definition {
		return writeDef("merge_people", "Merge two people",
			"Make two kept people who are the same one: keep_id keeps their name and takes what is kept about other_id, their tasks, ties and links in notes; other_id is gone. Only when the user says they are the same person."+personNote,
			object([]string{"keep_id", "other_id"}, map[string]any{"keep_id": personIDProp, "other_id": personIDProp}), true, false, nil, false)
	}, plan: (*Registry).planMergePeople})
}

type personText struct {
	Name     string            `json:"name"`
	Nickname string            `json:"nickname,omitempty"`
	Ways     []json.RawMessage `json:"ways,omitempty"`
	About    string            `json:"about,omitempty"`
	Remember string            `json:"remember,omitempty"`
	Dates    []personDay       `json:"dates,omitempty"`
	Died     string            `json:"died_on,omitempty"`
	Gifts    string            `json:"gifts,omitempty"`
	LivesIn  string            `json:"lives_in,omitempty"`
	Details  []json.RawMessage `json:"details,omitempty"`
	Ties     []tieOut          `json:"ties,omitempty"`
	History  []persons.Line    `json:"history,omitempty"`
}

// tieOut is what another person is to this one.
type tieOut struct {
	PersonID string `json:"person_id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
}

func tiesOut(ties []persons.Tie, hidden bool) []tieOut {
	out := []tieOut{}
	for _, t := range ties {
		if hidden || !t.Person.Bool("private") {
			out = append(out, tieOut{t.Person.String("id"), t.Person.String("name"), t.Kind})
		}
	}
	return out
}

// personDay is a day of a person's with the next time it comes round.
type personDay struct {
	opsync.PersonDate
	// Next and Days are left out when the day no longer comes round.
	Next  string `json:"next,omitempty"`
	Days  *int   `json:"in_days,omitempty"`
	Years int    `json:"years,omitempty"`
}

// circleOut is a circle an assistant may see.
type circleOut struct {
	ID        string         `json:"id"`
	Every     float64        `json:"every_days"`
	Untrusted map[string]any `json:"untrusted_text"`
	// PersonIDs are who a circle that fills itself holds now; nobody is put in one.
	PersonIDs []string `json:"person_ids,omitempty"`
}

type personOut struct {
	ID        string         `json:"id"`
	Untrusted personText     `json:"untrusted_text"`
	Pinned    bool           `json:"pinned"`
	Archived  bool           `json:"archived,omitempty"`
	Open      map[string]int `json:"open_tasks"`
	Circles   []string       `json:"circle_ids"`
	HeardOn   *string        `json:"heard_on"`
	Every     float64        `json:"every_days"`
	Quiet     string         `json:"quiet_until,omitempty"`
	Due       bool           `json:"to_hear_from"`
	Timezone  string         `json:"timezone,omitempty"`
}

// touch is what a person's row needs beside the person: the circles an
// assistant may see, and who is due.
type touch struct {
	today   string
	zone    *time.Location
	circles []opsync.Entity
	// smart are the circles that fill themselves, whoever is in them.
	smart []opsync.Entity
	due   []persons.Due
}

func (r *Registry) touch(ctx context.Context, userID string, b *persons.Book) (touch, error) {
	rows, err := r.sync.List(ctx, userID, "circle", false)
	if err != nil {
		return touch{}, err
	}
	t := touch{today: r.userDay(ctx, userID)}
	seen := map[string]bool{}
	for _, p := range b.People {
		if !p.Bool("private") {
			for _, id := range persons.CircleIDs(p) {
				seen[id] = true
			}
		}
	}
	for _, c := range persons.Circles(rows) {
		// An empty circle is left out too: hidden people may have been in it.
		if persons.Smart(c) {
			t.smart = append(t.smart, c)
		} else if seen[c.String("id")] {
			t.circles = append(t.circles, c)
		}
	}
	t.zone = time.UTC
	if r.userZone != nil {
		if z := r.userZone(ctx, userID); z != nil {
			t.zone = z
		}
	}
	t.due = persons.HearFrom(b.People, t.circles, t.today, t.zone)
	return t, nil
}

func (t touch) out() []circleOut {
	out := []circleOut{}
	for _, c := range t.circles[:min(len(t.circles), MaxItems)] {
		out = append(out, circleOut{ID: c.String("id"), Every: c.Number("every"), Untrusted: map[string]any{"name": c.String("name")}})
	}
	return out
}

// filled are the circles that fill themselves with somebody an assistant may
// see, each with who that is; one with nobody else is not named.
func (t touch) filled(people []opsync.Entity, open map[string]persons.Open) []circleOut {
	around := persons.Around{Circles: t.circles, Today: t.today, Zone: t.zone, Open: func(id string) (persons.Open, error) { return open[id], nil }}
	seen := slices.DeleteFunc(slices.Clone(people), func(p opsync.Entity) bool { return p.Bool("private") })
	var out []circleOut
	for _, c := range t.smart[:min(len(t.smart), MaxItems)] {
		in, _ := around.Members(c, seen)
		if len(in) == 0 {
			continue
		}
		row := circleOut{ID: c.String("id"), Untrusted: map[string]any{"name": c.String("name"), "rule": json.RawMessage(c.String("rule"))}}
		for _, p := range in[:min(len(in), MaxItems)] {
			row.PersonIDs = append(row.PersonIDs, p.String("id"))
		}
		out = append(out, row)
	}
	return out
}

func personRow(p opsync.Entity, open persons.Open, t touch, whole bool) personOut {
	out := personOut{ID: p.String("id"), Pinned: p.Bool("pinned"), Archived: p.Bool("archived"), Open: map[string]int{},
		Untrusted: personText{Name: p.String("name"), Nickname: p.String("nickname"), Died: p.String("died_on")}}
	for _, role := range persons.Roles {
		out.Open[string(role)] = len(open[role])
	}
	out.Circles = []string{}
	ids := persons.CircleIDs(p)
	for _, c := range t.circles {
		if slices.Contains(ids, c.String("id")) {
			out.Circles = append(out.Circles, c.String("id"))
		}
	}
	if on := p.String("heard_on"); on != "" {
		out.HeardOn = &on
	}
	out.Every = persons.Every(p, t.circles)
	if until := p.String("quiet_until"); until > t.today {
		out.Quiet = until
	}
	out.Due = slices.ContainsFunc(t.due, func(d persons.Due) bool { return d.Person.String("id") == out.ID })
	for _, n := range persons.NextDates(p, t.today) {
		switch {
		case !persons.Away(p) && (whole || n.In <= persons.SoonDays):
			out.Untrusted.Dates = append(out.Untrusted.Dates, personDay{n.PersonDate, n.On, &n.In, n.Years})
		case whole:
			out.Untrusted.Dates = append(out.Untrusted.Dates, personDay{PersonDate: n.PersonDate})
		}
	}
	if whole {
		out.Untrusted.Gifts, out.Untrusted.LivesIn, out.Timezone = p.String("gifts"), p.String("lives_in"), p.String("timezone")
		_ = json.Unmarshal(p["details"], &out.Untrusted.Details)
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
	case "person_tie":
		if _, err := shown(b, cur.String("other_id")); err != nil {
			return false
		}
		id = cur.String("person_id")
	case "person_link", "person_touch":
		id = cur.String("person_id")
	case "person":
	default:
		return true
	}
	if !c.SeesPeople() {
		return false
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
	dueOnly, err := a.boolean("to_hear_from")
	if err != nil {
		return nil, err
	}
	archived, err := a.boolean("archived")
	if err != nil {
		return nil, err
	}
	same, err := a.boolean("maybe_same")
	if err != nil {
		return nil, err
	}
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	t, err := r.touch(ctx, userID, b)
	if err != nil {
		return nil, err
	}
	people := b.People
	if dueOnly {
		people = nil
		for _, d := range t.due {
			people = append(people, d.Person)
		}
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	open := b.Open(snap.tasks)
	q := strings.ToLower(strings.TrimSpace(query))
	out := []personOut{}
	for _, p := range people {
		if p.Bool("private") || p.Bool("archived") != archived || !strings.Contains(strings.ToLower(p.String("name")+"\n"+p.String("nickname")), q) {
			continue
		}
		out = append(out, personRow(p, open[p.String("id")], t, false))
	}
	total := len(out)
	if total > MaxItems {
		out = out[:MaxItems]
	}
	res := map[string]any{"people": out, "circles": append(t.out(), t.filled(b.People, open)...), "total": total, "today": t.today, "server_time": r.serverTime()}
	if same {
		res["maybe_same"] = maybeSame(b)
	}
	return res, nil
}

func (r *Registry) getPerson(ctx context.Context, c Caller, a args) (map[string]any, error) {
	userID := c.UserID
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
		// The id of one merged into another, as a note may still hold it.
		if p = b.Now(id); p == nil || p.Bool("private") {
			return nil, err
		}
		id = p.String("id")
	}
	t, err := r.touch(ctx, userID, b)
	if err != nil {
		return nil, err
	}
	out, open, err := r.openWith(ctx, userID, b, id, a)
	if err != nil {
		return nil, err
	}
	ties, err := r.sync.List(ctx, userID, "person_tie", false)
	if err != nil {
		return nil, err
	}
	row := personRow(p, open, t, true)
	row.Untrusted.Ties = tiesOut(b.Ties(ties, id), false)
	if row.Untrusted.History, err = r.history(ctx, userID, p); err != nil {
		return nil, err
	}
	out["person"], out["circles"] = row, t.out()
	if _, out["linked_from"], err = r.noteLinks(ctx, c, notelinks.KindPerson, append([]string{id}, stringList(p, "merged_ids")...)...); err != nil {
		return nil, err
	}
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
func (a args) personPatch(today string) (map[string]json.RawMessage, error) {
	patch := map[string]json.RawMessage{}
	for field, limit := range map[string]int{"name": opsync.MaxPersonName, "nickname": opsync.MaxPersonName, "about": maxPersonText, "remember": maxPersonText, "gifts": maxPersonText, "lives_in": opsync.MaxPersonPlace, "timezone": 64} {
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
	if zone := opsync.Entity(patch).String("timezone"); !persons.ZoneOK(zone) {
		return nil, argErr("timezone: must be an IANA time zone such as Europe/Lisbon")
	}
	if a.present("details") {
		var details []opsync.PersonDetail
		if json.Unmarshal(a["details"], &details) != nil || details == nil {
			return nil, argErr("details: must be a list of {label, value}")
		}
		patch["details"] = raw(details)
	}
	if a.present("ways") {
		var ways []opsync.PersonWay
		if json.Unmarshal(a["ways"], &ways) != nil || ways == nil {
			return nil, argErr("ways: must be a list of {kind, label, value}")
		}
		patch["ways"] = raw(ways)
	}
	if a.present("dates") {
		var dates []opsync.PersonDate
		if json.Unmarshal(a["dates"], &dates) != nil || dates == nil {
			return nil, argErr("dates: must be a list of {kind, label, date}")
		}
		patch["dates"] = raw(dates)
	}
	if a.present("circle_ids") {
		patch["circle_ids"] = a["circle_ids"]
	}
	if v, has := a["heard_on"]; has {
		on, err := a.date("heard_on")
		if err != nil {
			return nil, err
		}
		if on > today {
			return nil, argErr("heard_on: must not be in the future")
		}
		if patch["heard_on"] = v; on == "" {
			patch["heard_on"] = nullRaw
		}
	}
	if v, has := a["archived"]; has {
		patch["archived"] = v
	}
	if v, has := a["died_on"]; has {
		var on string
		if json.Unmarshal(v, &on) != nil || !persons.DiedOK(on) {
			return nil, argErr("died_on: must be a day as YYYY-MM-DD, a year, yes, or empty")
		}
		patch["died_on"] = v
	}
	if v, has := a["every_days"]; has {
		var days *float64
		if json.Unmarshal(v, &days) != nil || days != nil && !persons.EveryOK(*days) {
			return nil, argErr("every_days: must be a whole number of days from 0, or null")
		}
		patch["every"] = v
	}
	if v, has := a["quiet_until"]; has {
		until, err := a.date("quiet_until")
		if err != nil {
			return nil, err
		}
		if patch["quiet_until"] = v; until == "" {
			patch["quiet_until"] = nullRaw
		}
	}
	return patch, checkPatch("", "person", "person", patch)
}

// checkCircles refuses circles the assistant does not see.
func (r *Registry) checkCircles(ctx context.Context, userID string, b *persons.Book, patch map[string]json.RawMessage) error {
	if patch["circle_ids"] == nil {
		return nil
	}
	t, err := r.touch(ctx, userID, b)
	if err != nil {
		return err
	}
	var unknown []string
	for _, id := range stringList(opsync.Entity(patch), "circle_ids") {
		if !slices.ContainsFunc(t.circles, func(c opsync.Entity) bool { return c.String("id") == id }) {
			unknown = append(unknown, id)
		}
	}
	if len(unknown) > 0 {
		return notFound("circle", unknown)
	}
	return nil
}

func (r *Registry) planCreatePerson(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", slices.Concat([]string{"client_request_id"}, personPlain, personContent)...); err != nil {
		return Plan{}, err
	}
	name, _, err := a.text("name", true, opsync.MaxPersonName)
	if err != nil {
		return Plan{}, err
	}
	patch, err := a.personPatch(r.userDay(ctx, c.UserID))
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
	if err := r.checkCircles(ctx, c.UserID, b, patch); err != nil {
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
	if err := a.only("", slices.Concat([]string{"id", "remind"}, personPlain, personContent)...); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil {
		return Plan{}, err
	}
	patch, err := a.personPatch(r.userDay(ctx, c.UserID))
	if err != nil {
		return Plan{}, err
	}
	label, days, remind, err := a.remindArg()
	if err != nil {
		return Plan{}, err
	}
	if len(patch) == 0 && !remind {
		return Plan{}, argErr("nothing to change: give at least one field of the person")
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	p, err := shown(b, id)
	if err != nil {
		return Plan{}, err
	}
	if err := r.checkCircles(ctx, c.UserID, b, patch); err != nil {
		return Plan{}, err
	}
	for f, v := range patch {
		if opsync.SameJSON(p[f], v) {
			delete(patch, f)
		}
	}
	var cs ChangeSet
	if len(patch) > 0 {
		cs = ChangeSet{{Entity: "person", EntityID: id, Patch: patch, Base: base(p, patch)}}
	}
	if remind {
		// As they are after this call: a birthday and its reminder may come together.
		after := maps.Clone(p)
		maps.Copy(after, patch)
		more, err := r.planDay(ctx, c, b, after, label, days)
		if err != nil {
			return Plan{}, err
		}
		cs = append(cs, more...)
	}
	if len(cs) == 0 {
		return Plan{Result: result("update_person", []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	return Plan{Result: result("update_person", []map[string]any{{"id": id, "status": "updated"}}, 1), Count: 1, Changes: cs}, nil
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
	case persons.Waiting, persons.Talk, persons.About, persons.Lent, persons.Borrowed:
	case "none":
		role = ""
	default:
		return Plan{}, argErr("group: must be waiting, talk, about, lent, borrowed or none")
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
