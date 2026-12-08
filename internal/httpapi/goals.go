package httpapi

import (
	"encoding/json"
	"net/http"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// goalWriteOK validates a goal create (existing nil) or patch: title is
// required on create, and when both start_date and target_date are set,
// target_date must not precede start_date (400 invalid_input).
func goalWriteOK(w http.ResponseWriter, body map[string]json.RawMessage, existing opsync.Entity) bool {
	if existing == nil {
		if _, has := body["done_at"]; !has {
			body["done_at"] = json.RawMessage("0")
		}
		if _, has := body["title"]; !has {
			writeError(w, http.StatusBadRequest, "invalid_input", "goal.title is required")
			return false
		}
	}
	start := goalDateField(body, existing, "start_date")
	target := goalDateField(body, existing, "target_date")
	if start != "" && target != "" && target < start {
		writeError(w, http.StatusBadRequest, "invalid_input", "goal.target_date must be on or after goal.start_date")
		return false
	}
	return true
}

func goalDateField(body map[string]json.RawMessage, existing opsync.Entity, key string) string {
	if raw, ok := body[key]; ok {
		var s string
		if json.Unmarshal(raw, &s) == nil {
			return s
		}
		return ""
	}
	if existing != nil {
		return existing.String(key)
	}
	return ""
}
