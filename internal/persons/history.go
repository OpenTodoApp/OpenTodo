package persons

import (
	"cmp"
	"encoding/json"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The days the user was in touch with a person (OpenSpec change people-history,
// design D1 and D2): the twin of web/src/lib/personHistory.ts, both read persons.vectors.json.

// MaxWhat is the longest line about a day in touch, in characters.
const MaxWhat = 280

// Hows are the ways of being in touch the app knows; "" does not say.
var Hows = []string{"met", "call", "message"}

// Line is one day in touch.
type Line struct {
	ID   string `json:"id"`
	On   string `json:"on"`
	How  string `json:"how"`
	What string `json:"what"`
	// bare is the last day in touch without a row of its own, as an app from
	// before this change or an import leaves it.
	bare bool
}

// DayID is the row of a day in touch made without more words, one a day.
func DayID(person, day string) string { return ids.NameID("person-touch", person+":"+day) }

// History are the days in touch with a person, the newest first.
func History(p opsync.Entity, rows []opsync.Entity) []Line {
	id, heard := p.String("id"), p.String("heard_on")
	created := map[string]float64{}
	var out []Line
	has := heard == ""
	for _, r := range rows {
		on := r.String("on")
		if dead(r) || r.String("person_id") != id || on == "" {
			continue
		}
		has = has || on == heard
		created[r.String("id")] = r.Number("created_at")
		out = append(out, Line{ID: r.String("id"), On: on, How: r.String("how"), What: r.String("what")})
	}
	if !has {
		out = append(out, Line{ID: DayID(id, heard), On: heard, bare: true})
	}
	slices.SortFunc(out, func(a, c Line) int {
		return cmp.Or(cmp.Compare(c.On, a.On), cmp.Compare(created[c.ID], created[a.ID]), cmp.Compare(a.ID, c.ID))
	})
	return out
}

func (l Line) write(person string, now int64) Write {
	return Write{"person_touch", l.ID, map[string]json.RawMessage{
		"person_id": raw(person), "on": raw(l.On), "how": raw(l.How), "what": raw(strings.TrimSpace(l.What)), "created_at": raw(now), "deleted_at": raw(nil)}}
}

// PlanLine puts a line in a person's history, in place of the one with its id
// when there is one. The person's last day in touch follows, and one it takes the
// place of gets a row, so that no day is lost.
func PlanLine(p opsync.Entity, rows []opsync.Entity, line Line, now int64) []Write {
	id, line := p.String("id"), Line{ID: line.ID, On: line.On, How: line.How, What: line.What}
	history := History(p, rows)
	i := slices.IndexFunc(history, func(l Line) bool { return l.ID == line.ID })
	var out []Write
	switch {
	case i < 0:
		history = append(history, line)
		out = append(out, line.write(id, now))
	case history[i].bare:
		history[i] = line
		out = append(out, line.write(id, now))
	default:
		patch := map[string]json.RawMessage{}
		was := history[i]
		for f, v := range map[string][2]string{"on": {was.On, line.On}, "how": {was.How, line.How}, "what": {was.What, strings.TrimSpace(line.What)}} {
			if v[0] != v[1] {
				patch[f] = raw(v[1])
			}
		}
		history[i] = line
		if len(patch) > 0 {
			out = append(out, Write{"person_touch", line.ID, patch})
		}
	}
	return append(out, heardWrites(p, history, now)...)
}

// PlanNoLine takes a line out of a person's history.
func PlanNoLine(p opsync.Entity, rows []opsync.Entity, line string, now int64) []Write {
	history := History(p, rows)
	i := slices.IndexFunc(history, func(l Line) bool { return l.ID == line })
	if i < 0 {
		return nil
	}
	var out []Write
	if !history[i].bare {
		out = append(out, Write{"person_touch", line, map[string]json.RawMessage{"deleted_at": raw(now)}})
	}
	return append(out, heardWrites(p, slices.Delete(history, i, i+1), now)...)
}

// heardWrites makes the newest line the last day in touch.
func heardWrites(p opsync.Entity, history []Line, now int64) []Write {
	var last any
	newest := ""
	for _, l := range history {
		if l.On > newest {
			newest, last = l.On, l.On
		}
	}
	if newest == p.String("heard_on") {
		return nil
	}
	out := []Write{{"person", p.String("id"), map[string]json.RawMessage{"heard_on": raw(last)}}}
	for _, l := range history {
		if l.bare && l.On != newest {
			out = append(out, l.write(p.String("id"), now))
		}
	}
	return out
}

// moveHistory gives keep the days in touch with other.
func moveHistory(keep, other opsync.Entity, rows []opsync.Entity, now int64) []Write {
	id, last := keep.String("id"), max(keep.String("heard_on"), other.String("heard_on"))
	var out []Write
	for _, l := range History(other, rows) {
		if !l.bare {
			out = append(out, Write{"person_touch", l.ID, map[string]json.RawMessage{"person_id": raw(id)}})
		} else if l.On != last {
			out = append(out, l.write(id, now))
		}
	}
	for _, l := range History(keep, rows) {
		if l.bare && l.On != last {
			out = append(out, l.write(id, now))
		}
	}
	return out
}

// NoteDay is what an app outside OpenTodo's own notes: a day in touch, and maybe
// how and what about. Said twice it is one line, and a day that stands without
// words takes them. id is the line when it is a new one.
func NoteDay(p opsync.Entity, rows []opsync.Entity, day Line, now int64) (Line, []Write) {
	day.What = strings.TrimSpace(day.What)
	plain := day.How == "" && day.What == ""
	if plain {
		day.ID = DayID(p.String("id"), day.On)
	}
	for _, l := range History(p, rows) {
		if l.On != day.On {
			continue
		}
		if plain || l.How == day.How && l.What == day.What {
			return l, nil
		}
		if l.How == "" && l.What == "" {
			day.ID = l.ID
		}
	}
	return day, PlanLine(p, rows, day, now)
}
