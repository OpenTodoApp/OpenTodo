package httpapi

import (
	"encoding/json"
	"net/http"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// createdByOK checks a task body's created_by (OpenSpec change task-created-by,
// design D4): the server writes it when the task is created, so a create may
// only name the caller or null and a patch only the stored value, both of which
// are dropped (an echo of a read task). Anything else is 400 invalid_input.
// existing is nil for a create.
func createdByOK(w http.ResponseWriter, entity, uid string, body map[string]json.RawMessage, existing opsync.Entity) bool {
	v, has := body["created_by"]
	if entity != "task" || !has {
		return true
	}
	same := opsync.SameJSON(existing["created_by"], v)
	if existing == nil {
		same = opsync.IsNull(v) || opsync.StringOf(v) == uid
	}
	if !same {
		writeError(w, http.StatusBadRequest, "invalid_input", "task.created_by is set by the server when the task is created and never changes")
		return false
	}
	delete(body, "created_by")
	return true
}
