package persons

import (
	"cmp"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The moments with the people a user keeps (OpenSpec change people-diary).

// MomentKinds are the kinds of moment, the usual one first.
var MomentKinds = []string{"together", "call", "message"}

// MaxMomentPeople is how many people one moment names.
const MaxMomentPeople = opsync.MaxBlockedBy

// aheadOfUTC is the furthest a user's day is ahead of the server's.
const aheadOfUTC = 14 * time.Hour

// MomentPeople are the ids of who was there.
func MomentPeople(m opsync.Entity) []string {
	var out []string
	_ = json.Unmarshal(m["person_ids"], &out)
	return out
}

// With reports whether a person was there.
func With(m opsync.Entity, person string) bool { return slices.Contains(MomentPeople(m), person) }

// Moments are the kept moments in the order of the diary: the newest day first,
// then the one written last.
func Moments(rows []opsync.Entity) []opsync.Entity {
	out := slices.DeleteFunc(slices.Clone(rows), func(m opsync.Entity) bool { return dead(m) || m.String("date") == "" })
	slices.SortFunc(out, func(a, b opsync.Entity) int {
		return cmp.Or(strings.Compare(b.String("date"), a.String("date")), cmp.Compare(b.Number("created_at"), a.Number("created_at")), strings.Compare(b.String("id"), a.String("id")))
	})
	return out
}

// CheckMoment says what is wrong with the fields of a moment to be written, ""
// for nothing. known reports whether the user has that person.
func CheckMoment(patch map[string]json.RawMessage, create bool, now time.Time, known func(id string) bool) string {
	if raw, has := patch["date"]; has || create {
		var day string
		if json.Unmarshal(raw, &day) != nil || day == "" {
			return "date is required (YYYY-MM-DD)"
		}
		if day > now.UTC().Add(aheadOfUTC).Format(time.DateOnly) {
			return "date must not be in the future"
		}
	}
	if raw, has := patch["kind"]; has {
		var kind string
		if json.Unmarshal(raw, &kind) != nil || !slices.Contains(MomentKinds, kind) {
			return "kind must be one of " + strings.Join(MomentKinds, ", ")
		}
	}
	if raw, has := patch["person_ids"]; has || create {
		var ids []string
		if json.Unmarshal(raw, &ids) != nil || len(ids) == 0 {
			return "person_ids needs at least one person"
		}
		for _, id := range ids {
			if !known(id) {
				return fmt.Sprintf("person_ids: no person %q", id)
			}
		}
	}
	return ""
}
