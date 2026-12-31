package agenttools

import (
	"encoding/base64"
	"strings"
	"testing"
)

// e2ee-rollback D3: undo_write never writes an earlier ciphertext again as a
// new op, which devices would refuse as an older version; the field is listed
// as not undoable and the rest of the write is undone.
func TestUndoWriteLeavesCiphertext(t *testing.T) {
	f := newFixture(t)
	env := "enc:v1:" + base64.RawURLEncoding.EncodeToString([]byte(strings.Repeat("n", 40)))
	f.task("u1", "t1", env, nil)
	out := f.mustCall(agent("u1"), "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "t1", "title": "Plant peppers", "priority": 1}}})
	undo := f.mustCall(agent("u1"), "undo_write", map[string]any{"write_id": out["write_id"], "confirm": true})
	status := map[string]string{}
	for _, x := range undo["fields"].([]undoField) {
		status[x.Field] = x.Status
	}
	if status["title"] != "not_undoable" || status["priority"] != "restore" {
		t.Fatalf("undo fields: %v", status)
	}
}
