package persons

import (
	"cmp"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// What one kept person is to another (OpenSpec change people-orbit, design D1),
// the twin of web/src/lib/ties.ts: both read persons.vectors.json.

// MaxTieKind is the longest word for a tie.
const MaxTieKind = 40

// TieKinds are the words the app translates; any other is the user's own.
var TieKinds = []string{
	"partner", "spouse", "ex", "parent", "child", "sibling", "grandparent", "grandchild", "stepparent", "stepchild", "godparent", "godchild", "auntuncle", "niecenephew", "cousin", "relative",
	"friend", "neighbour", "housemate", "colleague", "manager", "report", "mentor", "mentee", "introducer", "introduced",
}

// turned are the kinds that read differently from the other side.
var turned = map[string]string{
	"parent": "child", "child": "parent",
	"grandparent": "grandchild", "grandchild": "grandparent",
	"stepparent": "stepchild", "stepchild": "stepparent",
	"godparent": "godchild", "godchild": "godparent",
	"auntuncle": "niecenephew", "niecenephew": "auntuncle",
	"manager": "report", "report": "manager",
	"mentor": "mentee", "mentee": "mentor",
	"introducer": "introduced", "introduced": "introducer",
}

// ZoneOK reports whether a time zone may be kept: an IANA name, or empty for none.
func ZoneOK(name string) bool {
	if name == "Local" || len(name) > 64 {
		return false
	}
	_, err := time.LoadLocation(name)
	return err == nil
}

// TurnTie is what a tie is from the other side.
func TurnTie(kind string) string { return cmp.Or(turned[kind], kind) }

// Tie is another person seen from one person's page: Person is their Kind.
type Tie struct {
	ID     string
	Person opsync.Entity
	Kind   string
}

// Ties are a person's ties to people who are still kept, by name.
func (b *Book) Ties(rows []opsync.Entity, person string) []Tie {
	var out []Tie
	for _, t := range rows {
		a, c, kind := t.String("person_id"), t.String("other_id"), t.String("kind")
		if c == person {
			a, c, kind = c, a, TurnTie(kind)
		}
		if dead(t) || a != person || a == c || kind == "" || b.byID[a] == nil || b.byID[c] == nil {
			continue
		}
		out = append(out, Tie{t.String("id"), b.byID[c], kind})
	}
	slices.SortFunc(out, func(x, y Tie) int {
		return cmp.Or(cmp.Compare(key(plain(x.Person, "name")), key(plain(y.Person, "name"))), cmp.Compare(x.Person.String("id"), y.Person.String("id")))
	})
	return out
}

// TieID is the one row two people share, whoever is named first.
func TieID(a, b string) string { return ids.NameID("person-tie", min(a, b)+":"+max(a, b)) }

// tieKind is a kind as it is stored: one of the known words whatever its case,
// so that it turns over, or the user's own.
func tieKind(kind string) string {
	kind = strings.TrimSpace(kind)
	if known := strings.ToLower(kind); slices.Contains(TieKinds, known) {
		return known
	}
	return kind
}

// PlanTie makes other the kind of person, or with "" takes the tie away.
func (b *Book) PlanTie(rows []opsync.Entity, person, other, kind string, now int64) []Write {
	id, kind := TieID(person, other), tieKind(kind)
	was := ""
	for _, t := range b.Ties(rows, person) {
		if t.ID == id {
			was = t.Kind
		}
	}
	if was == kind {
		return nil
	}
	if kind == "" {
		return []Write{{"person_tie", id, opsync.Entity{"deleted_at": raw(now)}}}
	}
	patch := opsync.Entity{"person_id": raw(person), "other_id": raw(other), "kind": raw(kind)}
	if was == "" {
		// Only a new tie says when it was made: that is what an undo takes for a creation.
		patch["created_at"], patch["deleted_at"] = raw(now), raw(nil)
	}
	return []Write{{"person_tie", id, patch}}
}
