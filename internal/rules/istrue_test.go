package rules

import (
	"encoding/json"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// isTrue stays apart from Entity.Bool: only the exact literal true counts.
func TestIsTrueIsTheLiteral(t *testing.T) {
	for in, want := range map[string]bool{"true": true, " true": false, "true ": false, `"true"`: false, "false": false, "null": false, "1": false} {
		if got := isTrue(opsync.Entity{"f": json.RawMessage(in)}, "f"); got != want {
			t.Errorf("isTrue(%q) = %v, want %v", in, got, want)
		}
	}
	if isTrue(opsync.Entity{}, "f") {
		t.Error("isTrue of a missing field = true")
	}
}
