package sync

import (
	"context"
	"encoding/json"
	"maps"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Server-side completion of recurring tasks (OpenSpec change recurring-tasks,
// design D5), shared by the REST API, CalDAV and the AI assistant tools
// (mcp-write-tools D4). The web client computes the same thing in
// web/src/lib/recurring.ts; both derive the occurrence record id with
// ids.NameID so a server completion and a device completing the same
// occurrence offline converge to one record.

// recurringDue is the stored shape of task.due.
type recurringDue struct {
	Date string  `json:"date"`
	Time *string `json:"time,omitempty"`
	TZ   *string `json:"tz,omitempty"`
}

// OccurrenceID is the id of the completed record of one occurrence of a series.
func OccurrenceID(seriesID, date string) string {
	return ids.NameID("occurrence", seriesID+":"+date)
}

func decodeRecurringDue(raw json.RawMessage) *recurringDue {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	var d recurringDue
	if json.Unmarshal(raw, &d) != nil || d.Date == "" {
		return nil
	}
	return &d
}

// RecurringCompletion turns a write that completes an open recurring task into
// "record the occurrence and move the series": it removes completed_at from
// body, sets body.due to the next occurrence that is not an exception date and
// returns the fields of the occurrence record to create (with occurrence_date,
// OpenSpec change series-exceptions). A series standing on an exception date (a
// device rolled before it saw another's record) is repaired first, so the
// completion never lands on an exception (M5). It returns ok=false when the
// write is an ordinary one (no completion, no valid rule, already completed, or
// the end condition is reached, in which case the series completes like a
// plain task). A rotating series also gets body.assignee_id, the next person
// (OpenSpec change chore-rotation). today is the caller's calendar date
// (YYYY-MM-DD). It only reads.
func (s *Service) RecurringCompletion(ctx context.Context, uid, id string, body map[string]json.RawMessage, existing Entity, today string) (recordID string, record map[string]json.RawMessage, ok bool, err error) {
	completedAt, completing := body["completed_at"]
	if !completing || IsNull(completedAt) || !IsNull(existing["completed_at"]) || existing.Deleted() {
		return "", nil, false, nil
	}
	merged := Entity{}
	maps.Copy(merged, existing)
	maps.Copy(merged, body)
	// The rule in effect is the one this write sets, if any.
	merged["completed_at"] = json.RawMessage("null")
	series, isSeries := openSeries(id, merged)
	if !isSeries {
		return "", nil, false, nil
	}
	tasks, err := s.List(ctx, uid, "task", false)
	if err != nil {
		return "", nil, false, err
	}
	date, more, err := series.current(tasks, today)
	if err != nil || !more {
		return "", nil, false, err
	}
	at := series.standOn(date, today)
	b := series.budget(tasks, date, today)
	dueDate := ""
	if cur := decodeRecurringDue(at["due"]); cur != nil {
		dueDate = cur.Date
	}
	next, more, err := series.rule.Bounded(b.End).NextFree(dueDate, today, today, b.Taken, b.Except)
	if err != nil || !more {
		return "", nil, false, err
	}
	record = occurrenceRecord(at, id, date, date, int64(NumberOf(completedAt)))
	record["created_at"], record["completed_at"] = completedAt, completedAt
	// A write that closes the series as won't do skips its occurrence instead
	// (OpenSpec change wont-do, D2): the record is skipped, never a completion,
	// and the series itself stays open.
	if string(body["skipped"]) == "true" {
		record["skipped"] = json.RawMessage("true")
		delete(body, "skipped")
	}
	// A habit's full completion is not its tiny version (habits-home D5): the
	// record says so, so a concurrent tiny log converges by last-writer-wins.
	if string(merged["habit"]) == "true" {
		record["tiny"] = json.RawMessage("false")
	}
	delete(body, "completed_at")
	// Who completed it belongs to the occurrence (completed-date-filters D5).
	if by, has := body["completed_by"]; has {
		record["completed_by"] = by
		delete(body, "completed_by")
	}
	// The series' deadline and start move by the same days as its due date
	// (OpenSpec changes deadlines D8, someday-and-evening D8).
	maps.Copy(body, movedDates(at, date, next))
	// A rotating series passes the turn; the record keeps who held it
	// (chore-rotation D2).
	if err := s.rotateOnCompletion(ctx, at, body); err != nil {
		return "", nil, false, err
	}
	return OccurrenceID(id, date), record, true, nil
}

// CompletedOccurrences is the number of done occurrence records of the series
// id the user can see (OpenSpec change series-occurrences, design D2).
func (s *Service) CompletedOccurrences(ctx context.Context, uid, id string) (int, error) {
	tasks, err := s.List(ctx, uid, "task", false)
	if err != nil {
		return 0, err
	}
	return SeriesBudget(id, nil, tasks, "", "").Done, nil
}

// SeriesTasks are the live tasks the user can see, the rows a series' records
// are read from (RecordsOf, SeriesBudget, PlanActOn).
func (s *Service) SeriesTasks(ctx context.Context, uid string) ([]Entity, error) {
	return s.List(ctx, uid, "task", false)
}

// SubtasksToReopen is the ids of the subtasks a recurring checklist reopens as
// its series moves to the next occurrence (OpenSpec change recurring-checklists,
// D1): when the series has reopen_subtasks, every completed live descendant that
// has no rule of its own. Callers write completed_at null on each in the batch of
// the completion, as the web app does. It only reads.
func (s *Service) SubtasksToReopen(ctx context.Context, uid, seriesID string, series Entity) ([]string, error) {
	if !series.Bool("reopen_subtasks") {
		return nil, nil
	}
	tasks, err := s.List(ctx, uid, "task", false)
	if err != nil {
		return nil, err
	}
	return ReopenedSubtasks(seriesID, tasks), nil
}

// ReopenedSubtasks walks the live descendants of seriesID in tasks and returns
// the completed ones without a rule of their own.
func ReopenedSubtasks(seriesID string, tasks []Entity) []string {
	children := map[string][]Entity{}
	for _, t := range tasks {
		if p := t.String("parent_id"); p != "" && !t.Deleted() {
			children[p] = append(children[p], t)
		}
	}
	var out []string
	seen := map[string]bool{seriesID: true}
	for level := []string{seriesID}; len(level) > 0; {
		var next []string
		for _, id := range level {
			for _, c := range children[id] {
				cid := c.String("id")
				if seen[cid] {
					continue
				}
				seen[cid] = true
				next = append(next, cid)
				if !IsNull(c["completed_at"]) && c.String("recurrence") == "" {
					out = append(out, cid)
				}
			}
		}
		level = next
	}
	return out
}
