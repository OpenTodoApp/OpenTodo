package httpapi

import (
	"encoding/json"
	"fmt"
)

// checkProjectStatus validates status on a project write (OpenSpec change
// project-review-cadence, project-organization "Maintenance status"): REST
// accepts only active and maintenance, while sync accepts any string so a newer
// client's value is kept.
func checkProjectStatus(body map[string]json.RawMessage) string {
	raw, has := body["status"]
	if !has {
		return ""
	}
	var v string
	if json.Unmarshal(raw, &v) != nil || (v != "active" && v != "maintenance") {
		return fmt.Sprintf("project.status must be active or maintenance, got %s", raw)
	}
	return ""
}

// defaultProjectStatus gives every project representation its status: "active"
// when unset or empty, any other stored value as it is.
func defaultProjectStatus(e map[string]json.RawMessage) {
	if e == nil {
		return
	}
	if raw, has := e["status"]; !has || string(raw) == `""` {
		e["status"] = json.RawMessage(`"active"`)
	}
}

// defaultProjectFlags gives every project representation no_next_action
// (OpenSpec change loop-next-structure, project-organization "Needs a next
// action setting") and out_of_anytime (keep-project-out-of-anytime): false when
// unset. Sync's schema kind already refuses a value that is not a boolean on a
// write.
func defaultProjectFlags(e map[string]json.RawMessage) {
	if e == nil {
		return
	}
	for _, f := range []string{"no_next_action", "out_of_anytime"} {
		if raw, has := e[f]; !has || string(raw) != "true" {
			e[f] = json.RawMessage(`false`)
		}
	}
}
