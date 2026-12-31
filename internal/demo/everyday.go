package demo

import (
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The rest of the demo data (OpenSpec change demo-everyday-samples): notes,
// habits with kept days, a routine, tracked time and People, so every feature
// the demo turns on has something to show. Like seed.go, tables of constants
// turned into ops at seed time.

type noteSpec struct{ title, project, body string }

var notes = []noteSpec{
	{"Kitchen ideas", "home", "Warm wood and a light worktop. **Budget around 12k.**\n\n" +
		"- [x] Measure the room\n- [ ] Choose the worktop\n- [ ] Ask about the extractor fan\n\n" +
		"Brightwood can come on Thursday; Northside quoted 11.4k with six weeks' lead time."},
	{"Launch plan", "launch", "## Goal\nEvery current user hears about the release in the first week.\n\n" +
		"## Order\n1. Status page and pricing copy\n2. Landing page hero\n3. Launch emails, then the press kit\n\n" +
		"> Ship small, then tell people."},
	{"Books to read", "", "- *The Overstory*, Richard Powers\n- *Four Thousand Weeks*, Oliver Burkeman\n- *Piranesi*, Susanna Clarke"},
}

type habitSpec struct {
	title, part, color string // part: "morning", "afternoon" or "evening"
	target             int    // check-ins a week, 0 for every day
	kept               []int  // days from today that were done
}

var habits = []habitSpec{
	{"Read 20 pages", "evening", "#8b5cf6", 0, []int{-1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -12, -13}},
	{"Morning stretch", "morning", "#14b8a6", 0, []int{-1, -2, -3, -4, -5, -7, -8, -10}},
	{"Gym", "afternoon", "#f97316", 3, []int{-2, -4, -6, -9, -11}},
}

// entrySpec is tracked time on a task: day from today, start, minutes.
type entrySpec struct {
	task        string
	day, hh, mm int
	minutes     int
	note        string
}

var entries = []entrySpec{
	{"wallpaper", -2, 9, 30, 150, "Hallway done, kitchen next"},
	{"board", -1, 13, 0, 90, "Slides and a dry run"},
	{"relnotes", -1, 15, 30, 40, ""},
	{"pr42", -1, 10, 0, 20, ""},
}

type personSpec struct {
	key, name, about, remember, gifts string
	ways                              []opsync.PersonWay
	birthdayIn, heardAgo              int // days from today; 0 for none
	pinned, close                     bool
	task, role                        string
	touches                           []touchSpec
}

// touchSpec is a day in touch, so many days before today.
type touchSpec struct {
	ago       int
	how, what string
}

var people = []personSpec{
	{key: "priya", name: "Priya Shah", about: "Met at the climbing gym. Two kids, Leo and Ada.", gifts: "Pottery class\nThe new Sally Rooney novel",
		ways:       []opsync.PersonWay{{Kind: "phone", Label: "mobile", Value: "+44 20 7946 0018"}, {Kind: "email", Value: "priya@example.com"}},
		birthdayIn: 9, heardAgo: 40, pinned: true, close: true,
		touches: []touchSpec{{40, "met", "Lunch by the river, she starts a new job in spring"}, {96, "call", "Her trip to Porto"}, {150, "message", ""}}},
	{key: "chen", name: "Chen Li", about: "Engineering manager. Prefers written updates.", remember: "Ask how the half marathon went",
		ways: []opsync.PersonWay{{Kind: "email", Label: "work", Value: "chen@example.com"}}, heardAgo: 6, touches: []touchSpec{{6, "call", "The budget for next year"}}, task: "chen", role: "talk"},
	{key: "marco", name: "Marco Bianchi", about: "Plumber. Fixed the boiler last winter.",
		ways: []opsync.PersonWay{{Kind: "phone", Value: "+44 161 496 0451"}}, heardAgo: 3, task: "plumber", role: "talk"},
}

// everyday writes the notes, habits, routine, tracked time and People.
func (b *seeder) everyday(me string) error {
	for i, n := range notes {
		if _, err := b.create(me, "note", "", map[string]any{"title": n.title, "description": n.body, "project_id": b.orNil(n.project),
			"labels": []string{}, "position": b.ago(time.Duration(len(notes)-i) * h), "created_at": b.ago(time.Duration(3+i) * 24 * h), "deleted_at": nil}); err != nil {
			return err
		}
	}
	for i, hb := range habits {
		if err := b.habit(me, hb, len(tasks)+i+1); err != nil {
			return err
		}
	}
	// The Waiting follow-up starter on the waiting label. Routines never run on
	// a demo instance; the Routines page says automations are off.
	if _, err := b.create(me, "rule", "", map[string]any{"name": "Waiting follow-up", "enabled": true,
		"trigger":   map[string]any{"kind": "label.added", "label_id": b.ref["label:waiting"]},
		"condition": nil, "actions": nil,
		"steps": []any{
			map[string]any{"id": "a", "kind": "date", "in": map[string]any{"date": map[string]any{"literal": "today"}}},
			map[string]any{"id": "b", "kind": "add_comment", "in": map[string]any{"task": map[string]any{"ref": "trigger"},
				"text": map[string]any{"literal": map[string]any{"format": "Waiting since {a}"}}}},
			map[string]any{"id": "c", "kind": "change_tasks", "in": map[string]any{"tasks": map[string]any{"ref": "trigger"},
				"set": map[string]any{"literal": map[string]any{"due": map[string]any{"in_days": 3}}}}},
		},
		"position": 1, "deleted_at": nil}); err != nil {
		return err
	}
	for _, e := range entries {
		start := b.instant(e.day, e.hh, e.mm)
		if _, err := b.create(me, "time_entry", "", map[string]any{"task_id": b.ref[e.task], "user_id": me, "started_at": start,
			"ended_at": start + int64(e.minutes)*time.Minute.Milliseconds(), "note": e.note, "created_at": start, "deleted_at": nil}); err != nil {
			return err
		}
	}
	// One that ended an hour ago, so today has tracked time too.
	if _, err := b.create(me, "time_entry", "", map[string]any{"task_id": b.ref["pr42"], "user_id": me, "started_at": b.ago(75 * time.Minute),
		"ended_at": b.ago(h), "note": "", "created_at": b.ago(75 * time.Minute), "deleted_at": nil}); err != nil {
		return err
	}
	return b.people(me)
}

// habit writes a daily habit due today and a completed occurrence record for
// each kept day, the fields completing that day's occurrence writes.
func (b *seeder) habit(me string, hb habitSpec, position int) error {
	series := map[string]any{"title": hb.title, "due": b.due("0"), "recurrence": "every day", "habit": true, "habit_color": hb.color, "position": position, "created_at": b.ago(30 * 24 * h)}
	if hb.part == "evening" {
		series["evening"] = true
	} else {
		series["day_part"] = hb.part
	}
	if hb.target > 0 {
		series["habit_target"], series["habit_period"] = hb.target, "week"
	}
	rule, err := recurrence.Canonicalize("every day")
	if err != nil {
		return err
	}
	series["recurrence"] = rule
	id, err := b.create(me, "task", "", series)
	if err != nil {
		return err
	}
	for _, n := range hb.kept {
		day := b.today.AddDate(0, 0, n).Format("2006-01-02")
		// Only what differs from the defaults: a new entity reads every other field as its default.
		rec := map[string]any{"title": hb.title, "position": position, "series_id": id, "occurrence_date": day,
			"due": map[string]string{"date": day}, "completed_at": b.instant(n, 20, 0), "created_at": b.instant(n, 20, 0)}
		if hb.part == "evening" {
			rec["evening"] = true
		} else {
			rec["day_part"] = hb.part
		}
		if err := b.write(me, "task", opsync.OccurrenceID(id, day), rec); err != nil {
			return err
		}
	}
	return nil
}

// people switches Habits and People on (Habits would also follow from an open
// habit) and writes a circle, the people and their links.
func (b *seeder) people(me string) error {
	if err := b.write(me, "user_prefs", "me", map[string]any{"habits": "on", "people": "on"}); err != nil {
		return err
	}
	circle, err := b.create(me, "circle", "", map[string]any{"name": "Close friends", "color": "#10b981", "every": 30, "position": 1, "deleted_at": nil})
	if err != nil {
		return err
	}
	for i, p := range people {
		f := map[string]any{"name": p.name, "about": p.about, "remember": p.remember, "gifts": p.gifts, "ways": p.ways,
			"dates": []opsync.PersonDate{}, "circle_ids": []string{}, "pinned": p.pinned, "position": i + 1, "deleted_at": nil}
		if p.birthdayIn > 0 {
			f["dates"] = []opsync.PersonDate{{Kind: "birthday", Date: b.today.AddDate(0, 0, p.birthdayIn).Format("--01-02")}}
		}
		if p.heardAgo > 0 {
			f["heard_on"] = b.today.AddDate(0, 0, -p.heardAgo).Format("2006-01-02")
		}
		if p.close {
			f["circle_ids"] = []string{circle}
		}
		id, err := b.create(me, "person", "person:"+p.key, f)
		if err != nil {
			return err
		}
		for _, t := range p.touches {
			if _, err := b.create(me, "person_touch", "", map[string]any{"person_id": id, "on": b.today.AddDate(0, 0, -t.ago).Format("2006-01-02"),
				"how": t.how, "what": t.what, "created_at": b.ago(24 * h), "deleted_at": nil}); err != nil {
				return err
			}
		}
		if p.task == "" {
			continue
		}
		if err := b.write(me, "person_link", ids.NameID("person-link", id+":"+b.ref[p.task]), map[string]any{"person_id": id, "task_id": b.ref[p.task],
			"role": p.role, "name": "", "created_at": b.ago(24 * h), "deleted_at": nil}); err != nil {
			return err
		}
	}
	return nil
}
