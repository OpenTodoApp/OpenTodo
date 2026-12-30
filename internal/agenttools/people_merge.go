package agenttools

import (
	"context"
	"errors"

	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Two saved people who are one (OpenSpec change people-merge, design D5).

func (r *Registry) planMergePeople(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "keep_id", "other_id"); err != nil {
		return Plan{}, err
	}
	keep, err := a.str("keep_id")
	if err != nil {
		return Plan{}, err
	}
	other, err := a.str("other_id")
	if err != nil {
		return Plan{}, err
	}
	if c.Encrypted {
		return Plan{}, toolErr("encryption_enabled", "with end-to-end encryption only the user's devices can merge people")
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	for _, id := range []string{keep, other} {
		if _, err := shown(b, id); err != nil {
			return Plan{}, err
		}
	}
	cs, err := r.planMerge(ctx, c.UserID, b, keep, other)
	if err != nil {
		return Plan{}, err
	}
	return Plan{Result: result("merge_people", []map[string]any{{"id": keep, "merged_id": other, "status": "merged"}}, 1), Changes: cs, Count: 1}, nil
}

func (r *Registry) planMerge(ctx context.Context, userID string, b *persons.Book, keep, other string) (ChangeSet, error) {
	if keep == other {
		return nil, argErr("a person is merged with somebody else")
	}
	rows, stored := map[string][]opsync.Entity{}, map[string]opsync.Entity{}
	for _, entity := range []string{"person_link", "person_tie", "person_touch"} {
		all, err := r.sync.List(ctx, userID, entity, true)
		if err != nil {
			return nil, err
		}
		rows[entity] = all
		for _, e := range all {
			stored[entity+e.String("id")] = e
		}
	}
	// Every task, completed or kept away from assistants too: its link is the user's own.
	tasks, err := r.sync.List(ctx, userID, "task", false)
	if err != nil {
		return nil, err
	}
	writes, err := b.PlanMerge(tasks, rows["person_tie"], rows["person_touch"], keep, other, stamp())
	if errors.Is(err, persons.ErrTooMuch) {
		return nil, argErr(err.Error() + ": take something off one of them first")
	} else if err != nil {
		return nil, err
	}
	cs := make(ChangeSet, 0, len(writes))
	for _, w := range writes {
		cur := stored[w.Entity+w.ID]
		if w.Entity == "person" {
			cur = b.Person(w.ID)
		}
		cs = append(cs, Change{Entity: w.Entity, EntityID: w.ID, Create: cur == nil, Patch: w.Patch, Base: base(cur, w.Patch)})
	}
	return cs, nil
}

// samePair is two people who may be one.
type samePair struct {
	People []sameOut `json:"people"`
}

type sameOut struct {
	ID        string   `json:"id"`
	Untrusted linkName `json:"untrusted_text"`
}

type linkName struct {
	Name string `json:"name"`
}

// maybeSame is what list_people says of duplicates, private people left out.
func maybeSame(b *persons.Book) []samePair {
	out := []samePair{}
	for _, p := range b.MaybeSame() {
		if p[0].Bool("private") || p[1].Bool("private") || len(out) == MaxItems {
			continue
		}
		pair := samePair{}
		for _, x := range p {
			pair.People = append(pair.People, sameOut{ID: x.String("id"), Untrusted: linkName{x.String("name")}})
		}
		out = append(out, pair)
	}
	return out
}

// SamePeople is GET /api/v1/people/same: the user's own request, so a private
// person is not hidden.
func (r *Registry) SamePeople(ctx context.Context, userID string) (map[string]any, error) {
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	type person struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	pairs := []map[string][]person{}
	for _, p := range b.MaybeSame() {
		pairs = append(pairs, map[string][]person{"people": {{p[0].String("id"), p[0].String("name")}, {p[1].String("id"), p[1].String("name")}}})
	}
	return map[string]any{"pairs": pairs, "server_time": r.serverTime()}, nil
}

// PlanPersonMerge plans POST /api/v1/people/{id}/merge.
func (r *Registry) PlanPersonMerge(ctx context.Context, userID, keep, other string) (ChangeSet, error) {
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	for _, id := range []string{keep, other} {
		if b.Person(id) == nil {
			return nil, notFound("person", []string{id})
		}
	}
	return r.planMerge(ctx, userID, b, keep, other)
}
