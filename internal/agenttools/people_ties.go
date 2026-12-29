package agenttools

import (
	"context"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The ties between the people a user keeps (OpenSpec change people-orbit,
// design D1 and D4).

func (r *Registry) planTiePeople(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "person_id", "other_id", "kind"); err != nil {
		return Plan{}, err
	}
	person, err := a.str("person_id")
	if err != nil {
		return Plan{}, err
	}
	other, err := a.str("other_id")
	if err != nil {
		return Plan{}, err
	}
	kind, _, err := a.text("kind", false, persons.MaxTieKind)
	if err != nil {
		return Plan{}, err
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	for _, id := range []string{person, other} {
		if _, err := shown(b, id); err != nil {
			return Plan{}, err
		}
	}
	cs, err := r.planTie(ctx, c.UserID, b, person, other, kind)
	if err != nil {
		return Plan{}, err
	}
	status := "tied"
	switch {
	case len(cs) == 0:
		status = "unchanged"
	case strings.TrimSpace(kind) == "":
		status = "untied"
	}
	return Plan{Result: result("tie_people", []map[string]any{{"person_id": person, "other_id": other, "status": status}}, len(cs)), Changes: cs, Count: len(cs)}, nil
}

func (r *Registry) planTie(ctx context.Context, userID string, b *persons.Book, person, other, kind string) (ChangeSet, error) {
	kind = strings.TrimSpace(kind)
	if person == other {
		return nil, argErr("a tie is between two different people")
	}
	if strings.ContainsAny(kind, "\r\n") || utf8.RuneCountInString(kind) > persons.MaxTieKind {
		return nil, argErr(fmt.Sprintf("kind: must be one line of 1 to %d characters", persons.MaxTieKind))
	}
	rows, err := r.sync.List(ctx, userID, "person_tie", true)
	if err != nil {
		return nil, err
	}
	stored := map[string]opsync.Entity{}
	for _, t := range rows {
		stored[t.String("id")] = t
	}
	var cs ChangeSet
	for _, w := range b.PlanTie(rows, person, other, kind, stamp()) {
		cur := stored[w.ID]
		cs = append(cs, Change{Entity: w.Entity, EntityID: w.ID, Create: cur == nil, Patch: w.Patch, Base: base(cur, w.Patch)})
	}
	return cs, nil
}

// PersonTies is GET /api/v1/people/{id}/ties: the user's own request, so a
// private person is not hidden.
func (r *Registry) PersonTies(ctx context.Context, userID, id string) (map[string]any, error) {
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	if b.Person(id) == nil {
		return nil, notFound("person", []string{id})
	}
	rows, err := r.sync.List(ctx, userID, "person_tie", false)
	if err != nil {
		return nil, err
	}
	return map[string]any{"ties": tiesOut(b.Ties(rows, id), true), "server_time": r.serverTime()}, nil
}

// PlanPersonTie plans PUT and DELETE /api/v1/people/{id}/ties/{other}.
func (r *Registry) PlanPersonTie(ctx context.Context, userID, person, other, kind string) (ChangeSet, error) {
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	for _, id := range []string{person, other} {
		if b.Person(id) == nil {
			return nil, notFound("person", []string{id})
		}
	}
	return r.planTie(ctx, userID, b, person, other, kind)
}
