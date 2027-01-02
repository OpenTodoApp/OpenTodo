package email

import (
	"encoding/json"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/quickadd"
	"github.com/OpenTodoApp/opentodo/internal/quickadd/account"
)

// subjectField is one task field a subject read as a quick-add line sets.
type subjectField struct {
	name  string
	value json.RawMessage
}

// writtenSubject is the subject of a message the user wrote to their address:
// one with no reply or forward marker (OpenSpec change capture-everywhere, D6).
// A forwarded or replied subject describes someone else's mail, so its words
// are never read as dates; it returns "" for those, and for one longer than a
// title: nobody writes such a line, and reading it takes time that grows with its
// square.
func writtenSubject(subject string) string {
	s := strings.TrimSpace(subject)
	if s == "" || utf8.RuneCountInString(s) > MaxTitleRunes || StripSubjectPrefixes(s) != s {
		return ""
	}
	return s
}

// readSubject reads a written subject as quick add does, in the account's
// context at the time of receipt. ok is false when the subject should stay the
// title as it is: nothing understood, no title left, or a part the email path
// does not write (reminders, time already spent, a time sector).
func readSubject(subject string, a account.Data, at time.Time) (title string, fields []subjectField, ok bool) {
	ctx := a.Ctx
	t := at.In(a.Loc)
	ctx.Today, ctx.Now = t.Format(time.DateOnly), t.Format("15:04")
	r := quickadd.Parse(subject, ctx)
	title = strings.TrimSpace(r.Title)
	if title == "" || len(r.Reminders) > 0 || r.SpentMinutes > 0 || r.Sector != "" || r.AssigneeID != "" {
		return "", nil, false
	}
	add := func(name string, v any) {
		raw, _ := json.Marshal(v)
		fields = append(fields, subjectField{name, raw})
	}
	if r.Due != nil {
		d := map[string]string{"date": r.Due.Date}
		if r.Due.Time != "" {
			d["time"] = r.Due.Time
		}
		add("due", d)
	}
	if r.Deadline != "" {
		add("deadline", r.Deadline)
	}
	if r.Someday {
		add("start", "someday")
	} else if r.StartDate != "" {
		add("start", r.StartDate)
		if r.StartTime != "" {
			add("start_time", r.StartTime)
		}
	}
	if r.Evening {
		add("evening", true)
	}
	if r.DayPart != "" {
		add("day_part", r.DayPart)
	}
	if r.ProjectID != "" {
		add("project_id", r.ProjectID)
	}
	if r.Energy != "" {
		add("energy", r.Energy)
	}
	// Only labels that exist: an unknown one goes back into the title as written,
	// because the email path creates no labels.
	var ids []string
	for _, name := range r.Labels {
		if id := a.Labels[strings.ToLower(name)]; id != "" {
			ids = append(ids, id)
		} else {
			title += " @" + name
		}
	}
	if len(ids) > 0 {
		add("labels", ids)
	}
	if r.Priority > 0 {
		add("priority", r.Priority)
	}
	if r.EstimateMinutes > 0 {
		add("estimate_minutes", r.EstimateMinutes)
	}
	if r.Recurrence != "" {
		add("recurrence", r.Recurrence)
	}
	if len(fields) == 0 && title == subject {
		return "", nil, false
	}
	return trimCut(title, MaxTitleRunes), fields, true
}
