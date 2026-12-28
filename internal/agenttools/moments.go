package agenttools

import (
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The moments with the people a user keeps (OpenSpec change people-diary,
// design D3), under the switch of the people tools. A moment with somebody
// hidden from AI apps is in no answer, whoever else was there.

var personIDsProp = map[string]any{"type": "array", "minItems": 1, "maxItems": persons.MaxMomentPeople, "uniqueItems": true,
	"items": map[string]any{"type": "string"}, "description": "Who was there: person ids (see list_people)."}

func init() {
	day := func(text string) map[string]any {
		return map[string]any{"type": "string", "pattern": `^\d{4}-\d{2}-\d{2}$`, "description": text}
	}
	register(tool{
		def: readDef("list_moments", "List moments",
			"List the moments the user kept with people: calls, messages and time together, the newest day first, at most 200. Give person_id to know when they last spoke and about what."+personNote,
			object(nil, map[string]any{
				"person_id": map[string]any{"type": "string", "description": "Only moments with this person (see list_people)."},
				"from":      day("Only from this day on."), "to": day("Only up to this day."),
			})),
		read: (*Registry).listMoments,
	})
	register(tool{def: func(Caller) Definition {
		return writeDef("create_moment", "Keep a moment", "Write down a call, a message or time together that has happened, in the user's diary of People."+personNote,
			object([]string{"date", "person_ids"}, map[string]any{
				"date": day("The day it happened, not in the future."), "person_ids": personIDsProp,
				"kind":              map[string]any{"type": "string", "enum": persons.MomentKinds, "description": "Default together."},
				"text":              map[string]any{"type": "string", "maxLength": maxPersonText, "description": "What to keep of it."},
				"place":             map[string]any{"type": "string", "maxLength": maxMomentPlace, "description": "Where it was."},
				"client_request_id": requestIDProp,
			}), false, false, []string{"text", "place"}, true)
	}, plan: (*Registry).planCreateMoment})
}

const maxMomentPlace = 200

type momentOut struct {
	ID        string   `json:"id"`
	Date      string   `json:"date"`
	Kind      string   `json:"kind"`
	People    []string `json:"person_ids"`
	Untrusted struct {
		Text  string `json:"text"`
		Place string `json:"place,omitempty"`
	} `json:"untrusted_text"`
}

// momentShown reports whether an assistant may see a moment: nobody in it is
// hidden. One whose person was deleted is not shown either: whether they were
// hidden is no longer known here. Nor is one that names nobody.
func momentShown(b *persons.Book, m opsync.Entity) bool {
	there := persons.MomentPeople(m)
	return len(there) > 0 && !slices.ContainsFunc(there, func(id string) bool {
		_, err := shown(b, id)
		return err != nil
	})
}

func (r *Registry) listMoments(ctx context.Context, userID string, a args) (map[string]any, error) {
	in := map[string]string{}
	for _, f := range []string{"person_id", "from", "to"} {
		v, err := a.str(f)
		if err != nil {
			return nil, err
		}
		in[f] = v
	}
	b, err := r.book(ctx, userID)
	if err != nil {
		return nil, err
	}
	if id := in["person_id"]; id != "" {
		if _, err := shown(b, id); err != nil {
			return nil, err
		}
	}
	rows, err := r.sync.List(ctx, userID, "moment", false)
	if err != nil {
		return nil, err
	}
	out, total := []momentOut{}, 0
	for _, m := range persons.Moments(rows) {
		day := m.String("date")
		if (in["from"] != "" && day < in["from"]) || (in["to"] != "" && day > in["to"]) || (in["person_id"] != "" && !persons.With(m, in["person_id"])) || !momentShown(b, m) {
			continue
		}
		if total++; total > MaxItems {
			continue
		}
		o := momentOut{ID: m.String("id"), Date: day, Kind: m.String("kind"), People: persons.MomentPeople(m)}
		o.Untrusted.Text, o.Untrusted.Place = m.String("text"), m.String("place")
		out = append(out, o)
	}
	return map[string]any{"moments": out, "total": total, "server_time": r.serverTime()}, nil
}

func (r *Registry) planCreateMoment(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "date", "person_ids", "kind", "text", "place", "client_request_id"); err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{"kind": raw(persons.MomentKinds[0])}
	for field, limit := range map[string]int{"text": maxPersonText, "place": maxMomentPlace} {
		v, has, err := a.text(field, false, limit)
		if err != nil {
			return Plan{}, err
		}
		if has {
			patch[field] = raw(strings.TrimSpace(v))
		}
	}
	for _, f := range []string{"date", "person_ids", "kind"} {
		if a.present(f) {
			patch[f] = a[f]
		}
	}
	if err := checkPatch("", "moment", "moment", patch); err != nil {
		return Plan{}, err
	}
	b, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	for _, id := range persons.MomentPeople(patch) {
		if _, err := shown(b, id); err != nil {
			return Plan{}, err
		}
	}
	if msg := persons.CheckMoment(patch, true, r.now(), func(string) bool { return true }); msg != "" {
		return Plan{}, argErr(msg)
	}
	seed, err := a.requestID(c)
	if err != nil {
		return Plan{}, err
	}
	id := entityID(seed, 0)
	if seed != "" {
		all, err := r.sync.List(ctx, c.UserID, "moment", true)
		if err != nil {
			return Plan{}, err
		}
		if i := slices.IndexFunc(all, func(m opsync.Entity) bool { return m.String("id") == id }); i >= 0 {
			// A retry never writes to a moment the user deleted or hid since.
			if all[i].Deleted() || !momentShown(b, all[i]) {
				return Plan{}, toolErr("not_found", "the moment this client_request_id made is no longer visible to you; nothing was changed")
			}
			return Plan{Result: result("create_moment", []map[string]any{{"id": id, "status": "exists"}}, 0)}, nil
		}
	}
	patch["created_at"], patch["deleted_at"] = raw(stamp()), nullRaw
	return Plan{Result: result("create_moment", []map[string]any{{"id": id, "status": "created"}}, 1), Count: 1,
		Changes: ChangeSet{{Entity: "moment", EntityID: id, Create: true, Patch: patch, opSeed: seed}}}, nil
}
