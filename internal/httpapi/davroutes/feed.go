package davroutes

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/calfeed"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/syncscope"
)

// FeedTasks lists the user's visible open tasks with a due date, as the
// endpoint shows them (the calendar feed uses it).
func (s *Server) FeedTasks(r *http.Request, uid string) ([]calfeed.FeedTask, error) {
	return s.FeedTasksIn(r, uid, syncscope.Everything())
}

// FeedTasksIn is FeedTasks within a scope (calendar sync, sync-scope): the
// tasks of the calendars a CalDAV app password with that scope would list.
func (s *Server) FeedTasksIn(r *http.Request, uid string, scope syncscope.Scope) ([]calfeed.FeedTask, error) {
	d := &davRequest{s: s, r: r, user: &auth.User{ID: uid}, scope: scope}
	v, err := d.load()
	if err != nil {
		return nil, err
	}
	var out []calfeed.FeedTask
	for _, t := range v.tasks {
		if !isNullish(t["completed_at"]) || v.calendarOf(t) == "" {
			continue
		}
		if ft, ok := v.feedTask(t); ok {
			out = append(out, ft)
		}
	}
	return out, nil
}

// spanStart is the first day of a task drawn as a span (calfeed.SpanStart).
func spanStart(t opsync.Entity, dueDate string) string {
	return calfeed.SpanStart(string(t["span"]) == "true", idOf(t["start"]), dueDate)
}

// spanRecurrence gives a recurring span's first days (design D7): the RRULE of
// the do-on dates moved by the span's length when an RRULE can say it, else
// the first days of the occurrences in the feed window as RDATEs.
func spanRecurrence(rule recurrence.Rule, start, dueDate, today string) (string, []string) {
	days := 0
	if a, err := time.Parse(time.DateOnly, start); err == nil {
		if b, err := time.Parse(time.DateOnly, dueDate); err == nil {
			days = int(b.Sub(a).Hours() / 24)
		}
	}
	if rr, ok := rule.RRULEEarlier(days); ok {
		return rr, nil
	}
	to := recurrence.AddDays(today, calfeed.FeedFutureDays)
	dates, _, err := rule.Occurrences(dueDate, today, 0, dueDate, to)
	if err != nil {
		return "", nil
	}
	firsts := make([]string, len(dates))
	for i, d := range dates {
		firsts[i] = recurrence.AddDays(d, -days)
	}
	return "", firsts
}

// feedTask is a dated task as the feed and an event calendar write it; false
// for a task without a due date.
func (v *davView) feedTask(t opsync.Entity) (calfeed.FeedTask, bool) {
	var due struct {
		Date string  `json:"date"`
		Time *string `json:"time"`
		TZ   *string `json:"tz"`
	}
	if json.Unmarshal(t["due"], &due) != nil || due.Date == "" {
		return calfeed.FeedTask{}, false
	}
	id := idOf(t["id"])
	ft := calfeed.FeedTask{ID: id, Title: idOf(t["title"]), Description: idOf(t["description"]), Date: due.Date, Time: due.Time, TZ: due.TZ, Modified: v.modified[id]}
	_ = json.Unmarshal(t["estimate_minutes"], &ft.Estimate)
	_ = json.Unmarshal(t["priority"], &ft.Priority)
	ft.Start = spanStart(t, due.Date)
	ft.Places = v.placesOf(t)
	ft.Habit = string(t["habit"]) == "true"
	var rule string
	if json.Unmarshal(t["recurrence"], &rule) == nil && rule != "" {
		if parsed, err := recurrence.Parse(rule); err == nil {
			ft.RRULE = parsed.RRULE()
			if ft.Start != "" {
				ft.RRULE, ft.RDates = spanRecurrence(parsed, ft.Start, due.Date, v.today)
			}
		}
	}
	var labels []string
	_ = json.Unmarshal(t["labels"], &labels)
	for _, l := range labels {
		if name, ok := v.labels[l]; ok && name != "" {
			ft.Labels = append(ft.Labels, name)
		}
	}
	return ft, true
}

// placesOf is a task's calendar id and then its project's ancestors, nearest
// first (calsync-project-calendars).
func (v *davView) placesOf(t opsync.Entity) []string {
	cal := v.calendarOf(t)
	if cal == "" {
		return nil
	}
	out := []string{cal}
	seen := map[string]bool{cal: true}
	for p := v.projects[cal]; p != nil; {
		parent := idOf(p["parent_id"])
		if parent == "" || seen[parent] {
			break
		}
		seen[parent] = true
		out = append(out, parent)
		p = v.projects[parent]
	}
	return out
}
