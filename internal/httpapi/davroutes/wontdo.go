package davroutes

import (
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// createWontDo marks a task created as STATUS:CANCELLED as won't do (wont-do D6).
func createWontDo(f map[string]json.RawMessage, in *caldav.Inbound) {
	if in.Cancelled {
		f["skipped"] = json.RawMessage("true")
	}
}

// updateWontDo makes won't do follow STATUS (wont-do D6): CANCELLED marks it,
// COMPLETED or an open status clears the mark; a recurring series skips its
// occurrence (sync.RecurringCompletion). An occurrence record keeps its own state.
func updateWontDo(body map[string]json.RawMessage, cur opsync.Entity, in *caldav.Inbound, wasDone bool) {
	wasSkipped := string(cur["skipped"]) == "true"
	switch {
	case idOf(cur["series_id"]) != "":
	case in.Cancelled && (!wasDone || !wasSkipped):
		body["skipped"] = json.RawMessage("true")
	case !in.Cancelled && wasSkipped:
		body["skipped"] = json.RawMessage("false")
	}
}
