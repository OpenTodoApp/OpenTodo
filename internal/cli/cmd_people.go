package cli

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// People commands (OpenSpec change people, design D8): the people you keep and
// the open tasks with each, through /api/v1/people. They need a full-access
// token: `read` and `agent` tokens never reach people here.

const peopleUsage = "ot people [--archived]\not people show <id|name>\not people add <name> [--phone N] [--email A] [--about text] [--remember text] [--birthday D] [--date \"What=D\"] [--gifts text] [--circle C] [--every N|week|month|year|none|circles] [--lives-in town] [--timezone Z] [--detail \"What=text\"] [--pin]\not people edit <id|name> [--name N] [--phone N] [--email A] [--about text] [--remember text] [--birthday D] [--date \"What=D\"] [--gifts text] [--circle C] [--every N|week|month|year|none|circles] [--lives-in town] [--timezone Z] [--detail \"What=text\"] [--died YYYY-MM-DD|YYYY|yes] [--pin|--unpin]\not people notes <id|name>\not people link <id|name> <task> [--waiting|--talk|--lent|--borrowed]\not people unlink <id|name> <task>\not people tie <id|name> <id|name> <what the second is to the first>\not people untie <id|name> <id|name>\not people same\not people merge <id|name> <id|name> [--yes]\not people archive <id|name> [--undo]\not people export [id|name] [-o people.vcf]\not people remind <id|name> [--day name] [--before days|--off]\not people delete <id|name> [--yes]\not people meetings [--on day]\not people due\not people heard <id|name> [--on day] [--how met|call|message] [--about text]\not people pause <id|name> [--until YYYY-MM-DD|N|week|month|year]\not people resume <id|name>\not people circles\not people circle <name> [--every N|week|month|year|none] [--color #rrggbb] [--name N]\not people uncircle <name> [--yes]\not people contacts [text] --address A --user U [--add] [--update]"

var personFlags = []flagSpec{
	{Name: "nickname", Type: "string", Description: "another name you call them by"},
	{Name: "phone", Type: "string_list", Description: "a phone number (repeatable; replaces the ones they have)"},
	{Name: "email", Type: "string_list", Description: "an email address (repeatable; replaces the ones they have)"},
	{Name: "about", Type: "string", Description: "who they are"},
	{Name: "remember", Type: "string", Description: "what to remember about them"},
	{Name: "birthday", Type: "string", Description: "their birthday, YYYY-MM-DD, or MM-DD without the year; empty for none"},
	{Name: "date", Type: "string_list", Description: "another day of the year, \"What it is=YYYY-MM-DD\" or MM-DD (repeatable; replaces the ones they have; empty for none)"},
	{Name: "gifts", Type: "string", Description: "gift ideas"},
	{Name: "circle", Type: "string_list", Description: "a circle they are in, by name (repeatable; replaces the ones they have; empty for none)"},
	{Name: "every", Type: "string", Description: "how often to hear from them, whatever their circles say: a number of days, week, month, year or none; circles to go by their circles"},
	{Name: "lives-in", Type: "string", Description: "the town they live in"},
	{Name: "timezone", Type: "string", Description: "their time zone, such as Europe/Lisbon"},
	{Name: "detail", Type: "string_list", Description: "a line of your own, \"Shoe size=42\" (repeatable; replaces the ones they have; empty for none)"},
	{Name: "died", Type: "string", Description: "the day or year they died, or yes when you do not know it; empty for none"},
	{Name: "pin", Type: "bool", Description: "keep them at the top of People"},
	{Name: "unpin", Type: "bool", Description: "stop keeping them at the top"},
}

type personWay struct {
	Kind  string `json:"kind"`
	Label string `json:"label"`
	Value string `json:"value"`
}

// personRow is a person as GET /api/v1/people returns it, decrypted where this machine can.
type personRow struct {
	ID       string          `json:"id"`
	Name     string          `json:"name"`
	Nickname string          `json:"nickname"`
	Ways     json.RawMessage `json:"ways"`
	About    string          `json:"about"`
	Remember string          `json:"remember"`
	Dates    json.RawMessage `json:"dates"`
	Gifts    string          `json:"gifts"`
	Pinned   bool            `json:"pinned"`
	Archived bool            `json:"archived"`
	LivesIn  string          `json:"lives_in"`
	Timezone string          `json:"timezone"`
	Details  json.RawMessage `json:"details"`
	// MergedIDs are the people merged into them: a note may still link to one.
	MergedIDs []string        `json:"merged_ids"`
	Raw       json.RawMessage `json:"-"`
}

func (p personRow) ways() []personWay {
	var out []personWay
	_ = json.Unmarshal(p.Ways, &out)
	return out
}

func cmdPeople(a *App, ctx context.Context, g *globalFlags, args []string) error {
	if len(args) == 0 || strings.HasPrefix(args[0], "-") {
		return peopleList(a, ctx, g, args)
	}
	switch args[0] {
	case "list", "ls":
		return peopleList(a, ctx, g, args[1:])
	case "show":
		return peopleShow(a, ctx, g, args[1:])
	case "add", "create":
		return peopleSave(a, ctx, g, args[1:], "add")
	case "edit":
		return peopleSave(a, ctx, g, args[1:], "edit")
	case "notes":
		return peopleNotes(a, ctx, g, args[1:])
	case "link":
		return peopleLink(a, ctx, g, args[1:], "link")
	case "unlink":
		return peopleLink(a, ctx, g, args[1:], "unlink")
	case "same":
		return peopleSame(a, ctx, g, args[1:])
	case "merge":
		return peopleMerge(a, ctx, g, args[1:])
	case "tie", "untie":
		return peopleTie(a, ctx, g, args[1:], args[0])
	case "archive":
		return peopleArchive(a, ctx, g, args[1:])
	case "export":
		return peopleExport(a, ctx, g, args[1:])
	case "delete", "rm":
		return peopleDelete(a, ctx, g, args[1:])
	case "remind":
		return peopleRemind(a, ctx, g, args[1:])
	case "meetings":
		return peopleMeetings(a, ctx, g, args[1:])
	case "due":
		return peopleDue(a, ctx, g, args[1:])
	case "heard":
		return peopleHeard(a, ctx, g, args[1:])
	case "pause", "resume":
		return peoplePause(a, ctx, g, args[1:], args[0])
	case "circles":
		return peopleCircles(a, ctx, g, args[1:])
	case "circle":
		return peopleCircle(a, ctx, g, args[1:])
	case "uncircle":
		return peopleUncircle(a, ctx, g, args[1:])
	case "contacts":
		return peopleContacts(a, ctx, g, args[1:])
	}
	return usageErr("unknown people command %q (expected list, show, add, edit, notes, link, unlink, tie, untie, same, merge, archive, export, remind, delete, meetings, due, heard, pause, resume, circles, circle, uncircle or contacts)", args[0])
}

func (s *noteSession) people(ctx context.Context) ([]personRow, error) {
	raw, _, err := s.c.do(ctx, http.MethodGet, "/people", nil, nil)
	if err != nil {
		return nil, err
	}
	var page struct {
		People []json.RawMessage `json:"people"`
	}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode people: %w", err)
	}
	rows := make([]personRow, len(page.People))
	for i, r := range page.People {
		rows[i] = s.personFrom(r)
	}
	slices.SortStableFunc(rows, func(a, b personRow) int { return strings.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name)) })
	return rows, nil
}

// personFrom reads one person, each content field decrypted or "[encrypted]".
func (s *noteSession) personFrom(raw json.RawMessage) personRow {
	var m map[string]any
	if s.encrypted && json.Unmarshal(raw, &m) == nil {
		id, _ := m["id"].(string)
		for _, field := range e2ee.ContentFields["person"] {
			v, ok := m[field].(string)
			if !ok {
				continue
			}
			pt, ok := s.open("person", id, field, v)
			var list any
			switch {
			case !ok:
				m[field] = encryptedText
			case (field == "ways" || field == "dates" || field == "details") && json.Unmarshal([]byte(pt), &list) == nil:
				m[field] = list
			default:
				m[field] = pt
			}
		}
		raw, _ = json.Marshal(m)
	}
	p := personRow{Raw: raw}
	_ = json.Unmarshal(raw, &p)
	p.Raw = raw
	return p
}

func (s *noteSession) resolvePerson(ctx context.Context, ref string) (*personRow, error) {
	rows, err := s.people(ctx)
	if err != nil {
		return nil, err
	}
	same := func(p personRow) bool { return strings.EqualFold(p.Name, ref) }
	if i := slices.IndexFunc(rows, same); i >= 0 && slices.ContainsFunc(rows[i+1:], same) {
		return nil, usageErr("%q matches more than one person; use the id", ref)
	}
	return resolveRef(rows, ref, "person", "ot people", func(p *personRow) string { return p.ID }, func(p *personRow) string { return p.Name }, false)
}

func peopleList(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people list", g)
	archived := fs.Bool("archived", false, "the archived people instead")
	pos, err := a.parse(g, fs, "people list", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) != 0 {
		return usageErr("usage: ot people [--archived]")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	rows, err := s.people(ctx)
	if err != nil {
		return err
	}
	rows = slices.DeleteFunc(rows, func(p personRow) bool { return p.Archived != *archived })
	if g.json {
		out := make([]json.RawMessage, len(rows))
		for i, r := range rows {
			out[i] = r.Raw
		}
		return a.printJSON(out)
	}
	if len(rows) == 0 {
		fmt.Fprintln(a.Stdout, "No people.")
		return nil
	}
	tbl := newTable("ID", "NAME", "PHONE", "EMAIL")
	for _, r := range rows {
		first := map[string]string{}
		for _, w := range r.ways() {
			if first[w.Kind] == "" {
				first[w.Kind] = w.Value
			}
		}
		tbl.add(cell{text: shortID(r.ID), style: styleCyan}, plain(r.Name), plain(first["phone"]), plain(first["email"]))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

// personTasks is GET /api/v1/people/{id}/tasks decoded.
type personTasks struct {
	Open map[string][]struct {
		ID        string `json:"id"`
		Untrusted struct {
			Title string `json:"title"`
		} `json:"untrusted_text"`
	} `json:"open_tasks"`
}

// personGroupFlags are the groups `ot people link` can name; without one a task is about them.
var personGroupFlags = []flagSpec{
	{Name: "waiting", Type: "bool", Description: "the task waits on them (removes its assignees)"},
	{Name: "talk", Type: "bool", Description: "something to talk about with them"},
	{Name: "lent", Type: "bool", Description: "something of yours they have; completing the task says it is back"},
	{Name: "borrowed", Type: "bool", Description: "something of theirs you have"},
}

var personGroups = []struct{ key, label string }{{"waiting", "Waiting on them"}, {"talk", "To talk about"}, {"about", "About them"}, {"lent", "Lent to them"}, {"borrowed", "Borrowed from them"}}

// printPersonTasks prints the groups that hold a task; on an encrypted account
// titles are decrypted where this machine can.
func (s *noteSession) printPersonTasks(a *App, raw []byte) error {
	var d personTasks
	if err := json.Unmarshal(raw, &d); err != nil {
		return fmt.Errorf("decode a person's tasks: %w", err)
	}
	for _, group := range personGroups {
		if len(d.Open[group.key]) == 0 {
			continue
		}
		fmt.Fprintf(a.Stdout, "\n%s\n", group.label)
		for _, t := range d.Open[group.key] {
			title, ok := s.open("task", t.ID, "title", t.Untrusted.Title)
			if !ok {
				title = encryptedText
			}
			fmt.Fprintf(a.Stdout, "  %s  %s\n", shortID(t.ID), title)
		}
	}
	return nil
}

// maxMeetings is how many next meetings a person is shown with, meetingDays how
// far ahead they are looked for (people-in-meetings).
const (
	maxMeetings = 3
	meetingDays = 30
)

// meetings lists the next events a person is in, the soonest first; none while
// calendars are off on the server.
func (s *noteSession) meetings(ctx context.Context, id string, now time.Time) ([]eventRow, error) {
	today := now.Format(time.DateOnly)
	page, err := s.c.events(ctx, today, addDays(today, meetingDays))
	if ee, ok := errors.AsType[*exitError](err); ok && ee.jsonCode == "feeds_disabled" {
		return []eventRow{}, nil
	}
	if err != nil {
		return nil, err
	}
	rows, err := s.people(ctx)
	if err != nil {
		return nil, err
	}
	book, out := bookOf(rows), []eventRow{}
	for _, e := range page.Events {
		if len(out) == maxMeetings {
			break
		}
		if e.over(now) || !slices.ContainsFunc(book.In(e.Summary, e.Guests), func(p opsync.Entity) bool { return p.String("id") == id }) {
			continue
		}
		out = append(out, e)
	}
	return out, nil
}

func bookOf(rows []personRow) *persons.Book {
	all := make([]opsync.Entity, len(rows))
	for i, r := range rows {
		_ = json.Unmarshal(r.Raw, &all[i])
	}
	return persons.New(all, nil)
}

func peopleShow(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people show", g)
	pos, err := a.parse(g, fs, "people show", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot people show <id|name>")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	p, err := s.resolvePerson(ctx, strings.Join(pos, " "))
	if err != nil {
		return err
	}
	raw, _, err := s.c.do(ctx, http.MethodGet, "/people/"+url.PathEscape(p.ID)+"/tasks"+a.habitQuery(nil), nil, nil)
	if err != nil {
		return err
	}
	meetings, err := s.meetings(ctx, p.ID, a.Now())
	if err != nil {
		return err
	}
	if g.json {
		events := make([]json.RawMessage, len(meetings))
		for i, e := range meetings {
			events[i] = e.Raw
		}
		next, _ := json.Marshal(events)
		var tasks struct {
			Open json.RawMessage `json:"open_tasks"`
		}
		_ = json.Unmarshal(raw, &tasks)
		ties, _, err := s.c.do(ctx, http.MethodGet, "/people/"+url.PathEscape(p.ID)+"/ties", nil, nil)
		if err != nil {
			return err
		}
		var tied struct {
			Ties json.RawMessage `json:"ties"`
		}
		_ = json.Unmarshal(ties, &tied)
		lines, err := s.personHistory(ctx, *p)
		if err != nil {
			return err
		}
		history, _ := json.Marshal(lines)
		return a.printJSON(map[string]json.RawMessage{"person": p.Raw, "open_tasks": tasks.Open, "meetings": next, "ties": tied.Ties, "history": history})
	}
	touch, err := s.touchLines(ctx, *p, a.Now().Format(time.DateOnly))
	if err != nil {
		return err
	}
	name := p.Name
	if p.Nickname != "" {
		name += " (" + p.Nickname + ")"
	}
	fmt.Fprintf(a.Stdout, "%s  %s\n", shortID(p.ID), name)
	for _, w := range p.ways() {
		label := w.Label
		if label == "" {
			label = w.Kind
		}
		fmt.Fprintf(a.Stdout, "  %s: %s\n", label, w.Value)
	}
	for _, l := range touch {
		fmt.Fprintf(a.Stdout, "  %s\n", l)
	}
	around, err := s.aroundLines(ctx, *p, a.Now())
	if err != nil {
		return err
	}
	for _, l := range around {
		fmt.Fprintf(a.Stdout, "  %s\n", l)
	}
	for _, text := range []string{p.About, p.Remember} {
		if text != "" {
			fmt.Fprintf(a.Stdout, "\n%s\n", text)
		}
	}
	if p.Gifts != "" {
		fmt.Fprintf(a.Stdout, "\nGift ideas\n%s\n", p.Gifts)
	}
	if len(meetings) > 0 {
		fmt.Fprintln(a.Stdout, "\nNext meetings")
		for _, e := range meetings {
			fmt.Fprintf(a.Stdout, "  %s  %s  %s\n", e.Start.Date, eventClock(e), e.Summary)
		}
	}
	lines, err := s.personHistory(ctx, *p)
	if err != nil {
		return err
	}
	if len(lines) > 0 {
		fmt.Fprintln(a.Stdout, "\nHistory")
		for _, l := range lines[:min(len(lines), 5)] {
			fmt.Fprintf(a.Stdout, "  %s\n", l.words())
		}
	}
	return s.printPersonTasks(a, raw)
}

// peopleSave is add and edit: they take the same flags.
func peopleSave(a *App, ctx context.Context, g *globalFlags, args []string, verb string) error {
	fs := a.flagSet("people "+verb, g)
	text := map[string]*string{}
	for _, f := range personFlags {
		if f.Type == "string" {
			text[f.Name] = fs.String(f.Name, "", f.Description)
		}
	}
	if verb == "edit" {
		text["name"] = fs.String("name", "", "the new name")
	}
	var phones, emails, dates, circles, details stringList
	fs.Var(&details, "detail", "a line of your own, \"Shoe size=42\" (repeatable; replaces the ones they have)")
	fs.Var(&dates, "date", "another day of the year (repeatable; replaces the ones they have)")
	fs.Var(&circles, "circle", "a circle they are in (repeatable; replaces the ones they have)")
	fs.Var(&phones, "phone", "a phone number (repeatable; replaces the ones they have)")
	fs.Var(&emails, "email", "an email address (repeatable; replaces the ones they have)")
	pin := fs.Bool("pin", false, "keep them at the top of People")
	unpin := fs.Bool("unpin", false, "stop keeping them at the top")
	pos, err := a.parse(g, fs, "people "+verb, args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if *pin && *unpin {
		return usageErr("--pin and --unpin: give at most one")
	}
	body := map[string]any{}
	fs.Visit(func(f *flag.Flag) {
		if v, ok := text[f.Name]; ok {
			body[strings.ReplaceAll(f.Name, "-", "_")] = strings.TrimSpace(*v)
		}
	})
	if died, given := body["died"].(string); given {
		delete(body, "died")
		if body["died_on"] = strings.ToLower(died); !persons.DiedOK(strings.ToLower(died)) {
			return usageErr("invalid --died %q: use YYYY-MM-DD, a year, or yes when you do not know it", died)
		}
	}
	if every, given := body["every"].(string); given {
		if body["every"], err = ownRhythm(every); err != nil {
			return err
		}
	}
	var birthday *string
	if _, given := body["birthday"]; given {
		delete(body, "birthday")
		birthday = text["birthday"]
	}
	if *pin || *unpin {
		body["pinned"] = *pin
	}
	ref := strings.TrimSpace(strings.Join(pos, " "))
	if verb == "add" && ref == "" {
		return usageErr("usage: ot people add <name> [flags] (ot help people)")
	}
	if verb == "edit" && (ref == "" || birthday == nil && len(body)+len(phones)+len(emails)+len(dates)+len(circles)+len(details) == 0) {
		return usageErr("usage: ot people edit <id|name> [flags] (ot help people)")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	if s.encrypted {
		return &exitError{code: ExitNotPermitted, jsonCode: "encryption_enabled", msg: "this account uses end-to-end encryption: add and change people in the app. Nothing was sent."}
	}
	method, path, had, days := http.MethodPost, "/people", []personWay(nil), []opsync.PersonDate(nil)
	if verb == "add" {
		body["name"] = ref
	} else {
		p, err := s.resolvePerson(ctx, ref)
		if err != nil {
			return err
		}
		a.target(ref, p.ID, p.Name, "edited")
		method, path, had = http.MethodPatch, "/people/"+url.PathEscape(p.ID), p.ways()
		_ = json.Unmarshal(p.Dates, &days)
	}
	if len(phones)+len(emails) > 0 {
		body["ways"] = replaceWays(replaceWays(had, "phone", phones), "email", emails)
	}
	if birthday != nil || len(dates) > 0 {
		if body["dates"], err = personDates(days, birthday, dates); err != nil {
			return err
		}
	}
	if len(details) > 0 {
		if body["details"], err = personDetails(details); err != nil {
			return err
		}
	}
	if len(circles) > 0 {
		if body["circle_ids"], err = s.circleIDs(ctx, circles); err != nil {
			return err
		}
	}
	raw, _, err := s.c.do(ctx, method, path, body, nil)
	if err != nil || a.dryRun() {
		return err
	}
	p := s.personFrom(raw)
	switch {
	case g.json:
		return a.printJSON(p.Raw)
	case verb == "add":
		fmt.Fprintln(a.Stdout, p.ID)
	default:
		fmt.Fprintf(a.Stdout, "edited  %s  %s\n", shortID(p.ID), p.Name)
	}
	return nil
}

// replaceWays puts values in place of the ways of one kind; none given keeps
// them. A value they already have keeps its label.
func replaceWays(ways []personWay, kind string, values []string) []personWay {
	if len(values) == 0 {
		return ways
	}
	out := []personWay{}
	for _, v := range values {
		way := personWay{Kind: kind, Value: strings.TrimSpace(v)}
		if i := slices.IndexFunc(ways, func(w personWay) bool { return w.Kind == kind && w.Value == way.Value }); i >= 0 {
			way = ways[i]
		}
		out = append(out, way)
	}
	for _, w := range ways {
		if w.Kind != kind {
			out = append(out, w)
		}
	}
	return out
}

func peopleLink(a *App, ctx context.Context, g *globalFlags, args []string, verb string) error {
	fs := a.flagSet("people "+verb, g)
	var in [4]bool
	if verb == "link" {
		for i, f := range personGroupFlags {
			fs.BoolVar(&in[i], f.Name, false, f.Description)
		}
	}
	pos, err := a.parse(g, fs, "people "+verb, args)
	if err != nil {
		return a.helpOr("people", err)
	}
	group, groups := "about", 0
	for i, on := range in {
		if on {
			group, groups = personGroupFlags[i].Name, groups+1
		}
	}
	if len(pos) != 2 || groups > 1 {
		if verb == "link" {
			return usageErr("usage: ot people link <id|name> <task> [--waiting|--talk|--lent|--borrowed]")
		}
		return usageErr("usage: ot people unlink <id|name> <task>")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	p, err := s.resolvePerson(ctx, pos[0])
	if err != nil {
		return err
	}
	all, err := s.c.tasks(ctx)
	if err != nil {
		return err
	}
	t, err := resolveTaskOrTitle(all, pos[1])
	if err != nil {
		return err
	}
	method, body := http.MethodDelete, any(nil)
	if verb == "link" {
		method, body = http.MethodPut, map[string]any{"group": group}
	}
	a.target(pos[1], t.ID, t.Title, verb+"ed")
	raw, _, err := s.c.do(ctx, method, "/people/"+url.PathEscape(p.ID)+"/tasks/"+url.PathEscape(t.ID)+a.habitQuery(nil), body, nil)
	if err != nil || a.dryRun() {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	fmt.Fprintf(a.Stdout, "%s  %s\n", shortID(p.ID), p.Name)
	return s.printPersonTasks(a, raw)
}

func peopleDelete(a *App, ctx context.Context, g *globalFlags, args []string) error {
	return a.removeCmd(ctx, g, args, removeSpec{cmd: "people delete", help: "people", usage: "ot people delete <id|name> [--yes]",
		find: func(ctx context.Context, g *globalFlags, ref string) (*removal, error) {
			s, err := a.notesConnect(ctx, g)
			if err != nil {
				return nil, err
			}
			p, err := s.resolvePerson(ctx, ref)
			if err != nil {
				return nil, err
			}
			return &removal{c: s.c, id: p.ID, name: p.Name, path: "/people/" + p.ID, raw: p.Raw,
				prompt: fmt.Sprintf("Delete %s? The tasks stay.", p.Name)}, nil
		}})
}
