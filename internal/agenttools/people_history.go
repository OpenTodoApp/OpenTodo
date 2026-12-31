package agenttools

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The days the user was in touch with a person (OpenSpec change people-history,
// design D4).

// maxHistory is how many days in touch get_person gives, the newest ones.
const maxHistory = 20

var howProp = map[string]any{"type": "string", "enum": persons.Hows, "description": "met in person, by call or by message; left out when it is not known."}

// PersonDay is what a request says of a day in touch; what it leaves out is nil.
type PersonDay struct {
	On   *string `json:"on"`
	How  *string `json:"how"`
	What *string `json:"what"`
}

// Words reports whether it carries the user's own words, which an encrypted
// account's server never gets.
func (d PersonDay) Words() bool {
	return d.How != nil && *d.How != "" || d.What != nil && *d.What != ""
}

// over puts what is given in place of what a line says, and checks it. latest is
// the last day that may have come.
func (d PersonDay) over(l persons.Line, latest string) (persons.Line, error) {
	if d.On != nil {
		l.On = *d.On
	}
	if d.How != nil {
		l.How = *d.How
	}
	if d.What != nil {
		l.What = strings.TrimSpace(*d.What)
	}
	if t, err := time.Parse(time.DateOnly, l.On); err != nil || t.Format(time.DateOnly) != l.On {
		return l, argErr("on: must be a date in YYYY-MM-DD form")
	}
	if d.On != nil && l.On > latest {
		return l, argErr("on: must not be in the future")
	}
	if d.How != nil && l.How != "" && !slices.Contains(persons.Hows, l.How) {
		return l, argErr("how: must be " + strings.Join(persons.Hows, ", ") + " or empty")
	}
	if d.What != nil && (strings.ContainsAny(l.What, "\r\n") || utf8.RuneCountInString(l.What) > persons.MaxWhat) {
		return l, argErr(fmt.Sprintf("what: must be one line of at most %d characters", persons.MaxWhat))
	}
	return l, nil
}

// touches are the rows of days in touch, deleted ones too.
func (r *Registry) touches(ctx context.Context, userID string) ([]opsync.Entity, error) {
	return r.sync.List(ctx, userID, "person_touch", true)
}

// touchChanges are planned writes as changes.
func touchChanges(p opsync.Entity, rows []opsync.Entity, writes []persons.Write) ChangeSet {
	var cs ChangeSet
	for _, w := range writes {
		cur := p
		if w.Entity == "person_touch" {
			cur = nil
			if i := slices.IndexFunc(rows, func(e opsync.Entity) bool { return e.String("id") == w.ID }); i >= 0 {
				cur = rows[i]
			}
		}
		cs = append(cs, Change{Entity: w.Entity, EntityID: w.ID, Create: cur == nil, Patch: w.Patch, Base: base(cur, w.Patch)})
	}
	return cs
}

func (r *Registry) planNote(ctx context.Context, userID string, p opsync.Entity, in PersonDay, latest string) (persons.Line, ChangeSet, error) {
	day, err := in.over(persons.Line{ID: ids.New(), On: r.userDay(ctx, userID)}, latest)
	if err != nil {
		return day, nil, err
	}
	rows, err := r.touches(ctx, userID)
	if err != nil {
		return day, nil, err
	}
	line, writes := persons.NoteDay(p, rows, day, stamp())
	return line, touchChanges(p, rows, writes), nil
}

func (r *Registry) planNoteInTouch(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "person_id", "on", "how", "what"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("person_id")
	if err != nil {
		return Plan{}, err
	}
	var in PersonDay
	for name, to := range map[string]**string{"on": &in.On, "how": &in.How, "what": &in.What} {
		v, err := a.str(name)
		if err != nil {
			return Plan{}, err
		}
		if v != "" {
			*to = &v
		}
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	p, err := shown(b, id)
	if err != nil {
		return Plan{}, err
	}
	line, cs, err := r.planNote(ctx, c.UserID, p, in, r.userDay(ctx, c.UserID))
	if err != nil {
		return Plan{}, err
	}
	row, count := map[string]any{"person_id": id, "on": line.On, "status": "noted"}, 1
	if len(cs) == 0 {
		row["status"], count = "exists", 0
	}
	return Plan{Result: result("note_in_touch", []map[string]any{row}, count), Changes: cs, Count: count}, nil
}

// history are the newest days in touch with a person.
func (r *Registry) history(ctx context.Context, userID string, p opsync.Entity) ([]persons.Line, error) {
	rows, err := r.sync.List(ctx, userID, "person_touch", false)
	if err != nil {
		return nil, err
	}
	lines := persons.History(p, rows)
	return lines[:min(len(lines), maxHistory)], nil
}

// ownPerson is a person of the user's own request, so a private one is not hidden.
func (r *Registry) ownPerson(ctx context.Context, userID, id string) (opsync.Entity, []opsync.Entity, error) {
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	p := b.Person(id)
	if p == nil {
		return nil, nil, notFound("person", []string{id})
	}
	rows, err := r.touches(ctx, userID)
	return p, rows, err
}

// PersonHistory is GET /api/v1/people/{id}/history.
func (r *Registry) PersonHistory(ctx context.Context, userID, id string) (map[string]any, error) {
	p, rows, err := r.ownPerson(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	lines := persons.History(p, rows)
	if lines == nil {
		lines = []persons.Line{}
	}
	return map[string]any{"history": lines, "server_time": r.serverTime()}, nil
}

// PlanPersonDay plans POST /api/v1/people/{id}/history.
func (r *Registry) PlanPersonDay(ctx context.Context, userID, id string, in PersonDay, latest string) (persons.Line, ChangeSet, error) {
	p, _, err := r.ownPerson(ctx, userID, id)
	if err != nil {
		return persons.Line{}, nil, err
	}
	return r.planNote(ctx, userID, p, in, latest)
}

// PlanPersonLine plans PATCH and, without a change, DELETE
// /api/v1/people/{id}/history/{line}. It answers the line as it is after, or was.
func (r *Registry) PlanPersonLine(ctx context.Context, userID, id, line string, in *PersonDay, latest string) (persons.Line, ChangeSet, error) {
	p, rows, err := r.ownPerson(ctx, userID, id)
	if err != nil {
		return persons.Line{}, nil, err
	}
	history := persons.History(p, rows)
	i := slices.IndexFunc(history, func(l persons.Line) bool { return l.ID == line })
	if i < 0 {
		return persons.Line{}, nil, notFound("day in touch", []string{line})
	}
	if in == nil {
		return history[i], touchChanges(p, rows, persons.PlanNoLine(p, rows, line, stamp())), nil
	}
	next, err := in.over(history[i], latest)
	if err != nil {
		return next, nil, err
	}
	return next, touchChanges(p, rows, persons.PlanLine(p, rows, next, stamp())), nil
}
