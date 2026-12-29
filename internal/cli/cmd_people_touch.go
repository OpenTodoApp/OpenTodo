package cli

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Circles, being in touch and the days that come round every year (OpenSpec
// change people-in-touch), under the token rules of `ot people`.

const circleUsage = "usage: ot people circle <name> [--every N|week|month|year|none] [--color #rrggbb] [--name N]\n   or: ot people circle <name> [--in CIRCLE] [--lives-in PLACE] [--quiet N|month|year] [--open any|waiting|talk|about|lent|borrowed] [--birthday N]"

// rhythms are the words --every takes beside a number of days.
var rhythms = map[string]int{"none": 0, "day": 1, "week": 7, "month": 30, "year": 365}

func rhythmDays(word string) (int, error) {
	if n, ok := rhythms[strings.ToLower(word)]; ok {
		return n, nil
	}
	if n, err := strconv.Atoi(word); err == nil && n >= 0 && n <= 3650 {
		return n, nil
	}
	return 0, usageErr("invalid --every %q: use a number of days, week, month, year or none", word)
}

// ownRhythm is what --every of one person takes: a rhythm, or circles (or
// nothing) to go by their circles.
func ownRhythm(word string) (any, error) {
	if word == "" || strings.EqualFold(word, "circles") {
		return nil, nil
	}
	return rhythmDays(word)
}

// pauseEnd is the day a pause ends: a day of the calendar still to come, or a
// number of days, week, month or year from today; a week when nothing is given.
func pauseEnd(word string, now time.Time) (string, error) {
	today := now.Format(time.DateOnly)
	if t, err := time.Parse(time.DateOnly, word); err == nil && t.Format(time.DateOnly) > today {
		return word, nil
	}
	switch strings.ToLower(word) {
	case "":
		return addDays(today, persons.PauseDays), nil
	case "week":
		return addDays(today, 7), nil
	case "month":
		return now.AddDate(0, 1, 0).Format(time.DateOnly), nil
	case "year":
		return now.AddDate(1, 0, 0).Format(time.DateOnly), nil
	}
	if n, err := strconv.Atoi(word); err == nil && n >= 1 && n <= persons.MaxEvery {
		return addDays(today, n), nil
	}
	return "", usageErr("invalid --until %q: use a day after today as YYYY-MM-DD, a number of days, week, month or year", word)
}

// peopleArchive takes a person out of the lists, or with --undo brings them back.
func peopleArchive(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people archive", g)
	undo := fs.Bool("undo", false, "bring an archived person back")
	pos, err := a.parse(g, fs, "people archive", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot people archive <id|name> [--undo]")
	}
	said := "archived"
	if *undo {
		said = "back in People"
	}
	return a.patchPerson(ctx, g, strings.Join(pos, " "), map[string]any{"archived": !*undo}, said)
}

// patchPerson changes one person and says so.
func (a *App) patchPerson(ctx context.Context, g *globalFlags, ref string, body map[string]any, said string) error {
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	p, err := s.resolvePerson(ctx, ref)
	if err != nil {
		return err
	}
	a.target(ref, p.ID, p.Name, "edited")
	raw, _, err := s.c.do(ctx, http.MethodPatch, "/people/"+url.PathEscape(p.ID), body, nil)
	if err != nil || a.dryRun() {
		return err
	}
	if g.json {
		return a.printJSON(s.personFrom(raw).Raw)
	}
	fmt.Fprintf(a.Stdout, "%s  %s  %s\n", shortID(p.ID), p.Name, said)
	return nil
}

// peoplePause keeps a person out of who is due until a day, or ends that.
func peoplePause(a *App, ctx context.Context, g *globalFlags, args []string, verb string) error {
	fs, until := a.flagSet("people "+verb, g), new(string)
	if verb == "pause" {
		until = fs.String("until", "", "the day it is said again: YYYY-MM-DD, or a number of days, week, month or year from today")
	}
	pos, err := a.parse(g, fs, "people "+verb, args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot people %s <id|name>", verb)
	}
	body, said := map[string]any{"quiet_until": nil}, "no longer paused"
	if verb == "pause" {
		day, err := pauseEnd(strings.TrimSpace(*until), a.Now())
		if err != nil {
			return err
		}
		body["quiet_until"], said = day, "paused until "+day
	}
	return a.patchPerson(ctx, g, strings.Join(pos, " "), body, said)
}

func rhythmWords(every float64) string {
	switch every {
	case 0:
		return ""
	case 1:
		return "every day"
	case 7:
		return "every week"
	case 30:
		return "every month"
	case 365:
		return "every year"
	}
	return fmt.Sprintf("every %g days", every)
}

// circles are the live circles in their order, decrypted where this machine can.
func (s *noteSession) circles(ctx context.Context) ([]opsync.Entity, error) {
	raw, _, err := s.c.do(ctx, http.MethodGet, "/circles", nil, nil)
	if err != nil {
		return nil, err
	}
	var page struct {
		Circles []opsync.Entity `json:"circles"`
	}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode circles: %w", err)
	}
	for _, c := range page.Circles {
		for _, field := range e2ee.ContentFields["circle"] {
			text, ok := s.open("circle", c.String("id"), field, c.String(field))
			if !ok {
				text = encryptedText
			}
			c[field], _ = json.Marshal(text)
		}
	}
	return persons.Circles(page.Circles), nil
}

func circleID(c *opsync.Entity) string   { return c.String("id") }
func circleName(c *opsync.Entity) string { return c.String("name") }

func resolveCircle(rows []opsync.Entity, ref string) (*opsync.Entity, error) {
	return resolveRef(rows, ref, "circle", "ot people circles", circleID, circleName, false)
}

// circleIDs are the circles --circle names; an empty one stands for none.
func (s *noteSession) circleIDs(ctx context.Context, refs []string) ([]string, error) {
	rows, err := s.circles(ctx)
	if err != nil {
		return nil, err
	}
	ids := []string{}
	for _, ref := range refs {
		if strings.TrimSpace(ref) == "" {
			continue
		}
		c, err := resolveCircle(rows, ref)
		if err != nil {
			return nil, err
		}
		if persons.Smart(*c) {
			return nil, usageErr("%q fills itself: nobody is put in it", c.String("name"))
		}
		if id := circleID(c); !slices.Contains(ids, id) {
			ids = append(ids, id)
		}
	}
	return ids, nil
}

// personDates puts a birthday and other days in place of the ones of their
// kind; nil keeps them, an empty text clears them.
func personDates(had []opsync.PersonDate, birthday *string, others []string) ([]opsync.PersonDate, error) {
	out := []opsync.PersonDate{}
	add := func(kind, label, text string) error {
		d := opsync.PersonDate{Kind: kind, Label: strings.TrimSpace(label), Date: strings.TrimSpace(text)}
		if len(d.Date) == len("01-05") {
			d.Date = "--" + d.Date
		}
		if _, _, _, ok := d.Day(); !ok {
			return usageErr("invalid day %q: use YYYY-MM-DD, or MM-DD without the year", text)
		}
		out = append(out, d)
		return nil
	}
	for _, d := range had {
		if d.Kind == "birthday" && birthday == nil || d.Kind != "birthday" && others == nil {
			out = append(out, d)
		}
	}
	if birthday != nil && strings.TrimSpace(*birthday) != "" {
		if err := add("birthday", "", *birthday); err != nil {
			return nil, err
		}
	}
	for _, o := range others {
		if strings.TrimSpace(o) == "" {
			continue
		}
		label, day, ok := strings.Cut(o, "=")
		if !ok || strings.TrimSpace(label) == "" {
			return nil, usageErr("invalid --date %q: use \"What it is=YYYY-MM-DD\"", o)
		}
		if err := add("other", label, day); err != nil {
			return nil, err
		}
	}
	return out, nil
}

func entityOf(p personRow) opsync.Entity {
	var e opsync.Entity
	_ = json.Unmarshal(p.Raw, &e)
	return e
}

// dateWords is one of a person's days as it is read: "Birthday  2027-01-05  in 8 days, 41".
func dateName(n persons.Next) string {
	if n.Label == "" {
		return "Birthday"
	}
	return n.Label
}

func dateWords(n persons.Next) string {
	when := fmt.Sprintf("in %d days", n.In)
	switch n.In {
	case 0:
		when = "today"
	case 1:
		when = "tomorrow"
	}
	if n.Years > 0 {
		when += fmt.Sprintf(", %d years", n.Years)
	}
	return dateName(n) + "  " + n.On + "  " + when
}

// touchLines are what `ot people show` says about circles, being in touch and days.
func (s *noteSession) touchLines(ctx context.Context, p personRow, today string) ([]string, error) {
	circles, err := s.circles(ctx)
	if err != nil {
		return nil, err
	}
	e := entityOf(p)
	var names, out []string
	for _, c := range circles {
		if persons.InCircle(e, c) {
			names = append(names, c.String("name"))
		}
	}
	if len(names) > 0 {
		out = append(out, "circles: "+strings.Join(names, ", "))
	}
	if on := e.String("died_on"); on == "yes" {
		out = append(out, "died")
	} else if on != "" {
		out = append(out, "died: "+on)
	}
	if p.Archived {
		out = append(out, "archived")
	}
	touch := []string{}
	if on := e.String("heard_on"); on != "" {
		touch = append(touch, on)
	}
	if every := persons.Every(e, circles); every > 0 {
		touch = append(touch, rhythmWords(every))
	}
	if until := e.String("quiet_until"); until > today {
		touch = append(touch, "paused until "+until)
	}
	if len(touch) > 0 {
		out = append(out, "heard from: "+strings.Join(touch, ", "))
	}
	for _, n := range persons.NextDates(e, today) {
		if persons.Away(e) {
			out = append(out, dateName(n)+"  "+n.Date)
			continue
		}
		out = append(out, dateWords(n))
	}
	return out, nil
}

func peopleCircles(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people circles", g)
	pos, err := a.parse(g, fs, "people circles", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) != 0 {
		return usageErr("usage: ot people circles")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	rows, err := s.circles(ctx)
	if err != nil {
		return err
	}
	if g.json {
		if rows == nil {
			rows = []opsync.Entity{}
		}
		return a.printJSON(rows)
	}
	if len(rows) == 0 {
		fmt.Fprintln(a.Stdout, "No circles.")
		return nil
	}
	people, err := s.people(ctx)
	if err != nil {
		return err
	}
	everybody, names := make([]opsync.Entity, len(people)), map[string]string{}
	for i, p := range people {
		everybody[i], names[p.ID] = entityOf(p), p.Name
	}
	around := persons.Around{Circles: rows, Today: a.Now().Format(time.DateOnly), Zone: a.Now().Location(), Open: s.openWith(ctx, a)}
	tbl := newTable("ID", "NAME", "HEAR FROM", "PEOPLE")
	for _, c := range rows {
		in, err := around.Members(c, everybody)
		if err != nil {
			return err
		}
		said := make([]string, len(in))
		for i, p := range in {
			said[i] = names[p.String("id")]
		}
		when := rhythmWords(c.Number("every"))
		if persons.Smart(c) {
			when = ruleWords(c, rows)
		}
		tbl.add(cell{text: shortID(c.String("id")), style: styleCyan}, plain(c.String("name")), plain(when), plain(strings.Join(said, ", ")))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

// openWith reads what is open with a person, once each.
func (s *noteSession) openWith(ctx context.Context, a *App) func(string) (persons.Open, error) {
	read := map[string]persons.Open{}
	return func(id string) (persons.Open, error) {
		if open, ok := read[id]; ok {
			return open, nil
		}
		raw, _, err := s.c.do(ctx, http.MethodGet, "/people/"+url.PathEscape(id)+"/tasks"+a.habitQuery(nil), nil, nil)
		if err != nil {
			return nil, err
		}
		var page struct {
			Open persons.Open `json:"open_tasks"`
		}
		if err := json.Unmarshal(raw, &page); err != nil {
			return nil, fmt.Errorf("decode a person's tasks: %w", err)
		}
		read[id] = page.Open
		return page.Open, nil
	}
}

// ruleWords are the conditions of a circle that fills itself, "in Berlin, quiet for 90 days".
func ruleWords(c opsync.Entity, circles []opsync.Entity) string {
	rule, ok := persons.RuleOf(c)
	if !ok {
		return "by itself"
	}
	var out []string
	for _, from := range circles {
		if from.String("id") == rule.Circle {
			out = append(out, "of "+from.String("name"))
		}
	}
	if rule.Place != "" {
		out = append(out, "in "+rule.Place)
	}
	if rule.Quiet > 0 {
		out = append(out, fmt.Sprintf("quiet for %d days", rule.Quiet))
	}
	if rule.Open != "" {
		out = append(out, "open: "+rule.Open)
	}
	if rule.Birthday != nil {
		out = append(out, fmt.Sprintf("birthday in %d days", *rule.Birthday))
	}
	return strings.Join(out, ", ")
}

// conditions are the flags that make a circle fill itself; nil is one not given,
// and an empty one takes its condition away.
type conditions struct{ in, place, quiet, open, birthday *string }

func (f conditions) given() bool {
	return f.in != nil || f.place != nil || f.quiet != nil || f.open != nil || f.birthday != nil
}

// onto puts the conditions given in place of those a circle had.
func (f conditions) onto(rule persons.Rule, circles []opsync.Entity) (persons.Rule, error) {
	if f.in != nil {
		rule.Circle = ""
		if *f.in != "" {
			c, err := resolveCircle(circles, *f.in)
			if err != nil {
				return rule, err
			}
			if persons.Smart(*c) {
				return rule, usageErr("%q fills itself: --in takes a circle whose people were chosen", c.String("name"))
			}
			rule.Circle = c.String("id")
		}
	}
	if f.place != nil {
		rule.Place = *f.place
	}
	if f.quiet != nil {
		rule.Quiet = 0
		if *f.quiet != "" {
			n, err := rhythmDays(*f.quiet)
			if err != nil || n < 1 {
				return rule, usageErr("invalid --quiet %q: use a number of days, week, month or year", *f.quiet)
			}
			rule.Quiet = n
		}
	}
	if f.open != nil {
		rule.Open = strings.ToLower(*f.open)
		if rule.Open != "" && rule.Open != persons.OpenAny && !slices.Contains(persons.Roles, persons.Role(rule.Open)) {
			return rule, usageErr("invalid --open %q: use any, waiting, talk, about, lent or borrowed", *f.open)
		}
	}
	if f.birthday != nil {
		rule.Birthday = nil
		if *f.birthday != "" {
			n, err := strconv.Atoi(*f.birthday)
			if err != nil || n < 0 || n > 366 {
				return rule, usageErr("invalid --birthday %q: use within how many days, 0 to 366", *f.birthday)
			}
			rule.Birthday = &n
		}
	}
	return rule, nil
}

// peopleCircle makes a circle, or changes the one with that id or name.
func peopleCircle(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people circle", g)
	every := fs.String("every", "", "how often to hear from them: a number of days, week, month, year or none")
	color := fs.String("color", "", "colour as #rrggbb")
	name := fs.String("name", "", "the new name of a circle you have")
	fs.String("in", "", "fills itself: with people of this circle")
	fs.String("lives-in", "", "fills itself: who lives there")
	fs.String("quiet", "", "fills itself: who you were not in touch with for a number of days, week, month or year")
	fs.String("open", "", "fills itself: with whom something is open: any, waiting, talk, about, lent or borrowed")
	fs.String("birthday", "", "fills itself: whose birthday is within so many days")
	pos, err := a.parse(g, fs, "people circle", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	var when conditions
	fs.Visit(func(f *flag.Flag) {
		said := strings.TrimSpace(f.Value.String())
		switch f.Name {
		case "in":
			when.in = &said
		case "lives-in":
			when.place = &said
		case "quiet":
			when.quiet = &said
		case "open":
			when.open = &said
		case "birthday":
			when.birthday = &said
		}
	})
	if when.given() && *every != "" {
		return usageErr("a circle that fills itself has no rhythm: leave out --every")
	}
	ref := strings.TrimSpace(strings.Join(pos, " "))
	if ref == "" {
		return usageErr(circleUsage)
	}
	body := map[string]any{}
	if *every != "" {
		if body["every"], err = rhythmDays(*every); err != nil {
			return err
		}
	}
	if *color != "" {
		body["color"] = *color
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	rows, err := s.circles(ctx)
	if err != nil {
		return err
	}
	method, path := http.MethodPost, "/circles"
	i := slices.IndexFunc(rows, func(c opsync.Entity) bool {
		return c.String("id") == ref || strings.EqualFold(c.String("name"), ref)
	})
	if when.given() {
		var had persons.Rule
		if i >= 0 {
			had, _ = persons.RuleOf(rows[i])
		}
		rule, err := when.onto(had, rows)
		if err != nil {
			return err
		}
		body["rule"] = rule.Text()
	}
	if i >= 0 {
		if *every != "" && persons.Smart(rows[i]) {
			return usageErr("%q fills itself, so it has no rhythm", rows[i].String("name"))
		}
		if *name != "" {
			body["name"] = strings.TrimSpace(*name)
		}
		if len(body) == 0 {
			return usageErr(circleUsage)
		}
		id := rows[i].String("id")
		a.target(ref, id, rows[i].String("name"), "edited")
		method, path = http.MethodPatch, "/circles/"+url.PathEscape(id)
	} else if *name != "" {
		return usageErr("no circle %q to rename (ot people circles)", ref)
	} else {
		body["name"] = ref
	}
	if s.encrypted && (body["name"] != nil || body["rule"] != nil) {
		return &exitError{code: ExitNotPermitted, jsonCode: "encryption_enabled", msg: "this account uses end-to-end encryption: name circles and set who fills them in the app. Nothing was sent."}
	}
	raw, _, err := s.c.do(ctx, method, path, body, nil)
	if err != nil || a.dryRun() {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var c opsync.Entity
	if err := json.Unmarshal(raw, &c); err != nil {
		return fmt.Errorf("decode a circle: %w", err)
	}
	fmt.Fprintln(a.Stdout, c.String("id"))
	return nil
}

func peopleUncircle(a *App, ctx context.Context, g *globalFlags, args []string) error {
	return a.removeCmd(ctx, g, args, removeSpec{cmd: "people uncircle", help: "people", usage: "ot people uncircle <name> [--yes]",
		find: func(ctx context.Context, g *globalFlags, ref string) (*removal, error) {
			s, err := a.notesConnect(ctx, g)
			if err != nil {
				return nil, err
			}
			rows, err := s.circles(ctx)
			if err != nil {
				return nil, err
			}
			c, err := resolveCircle(rows, ref)
			if err != nil {
				return nil, err
			}
			raw, _ := json.Marshal(*c)
			return &removal{c: s.c, id: circleID(c), name: circleName(c), path: "/circles/" + circleID(c), raw: raw,
				prompt: fmt.Sprintf("Delete the circle %s? Its people stay.", circleName(c))}, nil
		}})
}

func peopleHeard(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people heard", g)
	on := fs.String("on", "", "the day: YYYY-MM-DD, today, yesterday or a weekday")
	pos, err := a.parse(g, fs, "people heard", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot people heard <id|name> [--on day]")
	}
	day, err := dayOf(*on, a.Now())
	if err != nil {
		return err
	}
	if day.After(a.Now()) {
		return usageErr("invalid --on %q: that day has not come yet", *on)
	}
	return a.patchPerson(ctx, g, strings.Join(pos, " "), map[string]any{"heard_on": day.Format(time.DateOnly)}, "heard from on "+day.Format(time.DateOnly))
}

type dueRow struct {
	Person json.RawMessage `json:"person"`
	// Days since they were heard from or, when Heard is false, were added.
	Days  int     `json:"days"`
	Heard bool    `json:"heard"`
	Every float64 `json:"every_days"`
}

type dateRow struct {
	Person json.RawMessage `json:"person"`
	opsync.PersonDate
	Next  string `json:"next"`
	In    int    `json:"in_days"`
	Years int    `json:"years"`
}

func peopleDue(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people due", g)
	pos, err := a.parse(g, fs, "people due", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) != 0 {
		return usageErr("usage: ot people due")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	rows, err := s.people(ctx)
	if err != nil {
		return err
	}
	circles, err := s.circles(ctx)
	if err != nil {
		return err
	}
	today := a.Now().Format(time.DateOnly)
	names, all := map[string]personRow{}, make([]opsync.Entity, len(rows))
	hear, dates := []dueRow{}, []dateRow{}
	var hearLines, dateLines []string
	for i, p := range rows {
		names[p.ID], all[i] = p, entityOf(p)
	}
	for _, d := range persons.HearFrom(all, circles, today, a.Now().Location()) {
		p, since := names[d.Person.String("id")], "added"
		if d.Heard {
			since = "heard from"
		}
		hear = append(hear, dueRow{p.Raw, d.Days, d.Heard, d.Every})
		hearLines = append(hearLines, fmt.Sprintf("  %s  %s  %s %d days ago, %s", shortID(p.ID), p.Name, since, d.Days, rhythmWords(d.Every)))
	}
	type line struct {
		in   int
		row  dateRow
		text string
	}
	var soon []line
	for i, p := range rows {
		for _, n := range persons.Coming(all[i], today) {
			if n.In <= persons.SoonDays {
				soon = append(soon, line{n.In, dateRow{p.Raw, n.PersonDate, n.On, n.In, n.Years}, fmt.Sprintf("  %s  %s  %s", shortID(p.ID), p.Name, dateWords(n))})
			}
		}
	}
	slices.SortStableFunc(soon, func(a, b line) int { return a.in - b.in })
	for _, l := range soon {
		dates, dateLines = append(dates, l.row), append(dateLines, l.text)
	}
	if g.json {
		return a.printJSON(map[string]any{"to_hear_from": hear, "dates": dates})
	}
	if len(hear)+len(dates) == 0 {
		fmt.Fprintln(a.Stdout, "Nobody to hear from, and no date in the next 30 days.")
		return nil
	}
	if len(hearLines) > 0 {
		fmt.Fprintf(a.Stdout, "Time to hear from\n%s\n", strings.Join(hearLines, "\n"))
	}
	if len(dateLines) > 0 {
		if len(hearLines) > 0 {
			fmt.Fprintln(a.Stdout)
		}
		fmt.Fprintf(a.Stdout, "Coming up\n%s\n", strings.Join(dateLines, "\n"))
	}
	return nil
}
