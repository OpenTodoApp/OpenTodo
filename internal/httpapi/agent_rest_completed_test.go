package httpapi

import (
	"encoding/json"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// TestAgentPatchCompletedAt (GitHub issue 3646): an agent token completes an open
// task, reopens a completed one, and is refused a new time on a completed task
// instead of having it dropped.
func TestAgentPatchCompletedAt(t *testing.T) {
	open := opsync.Entity{"completed_at": json.RawMessage("null")}
	done := opsync.Entity{"completed_at": json.RawMessage("1700000000000")}
	at := map[string]json.RawMessage{"completed_at": json.RawMessage("1690000000000")}
	if calls, refusal := agentPatchTaskCalls("t1", at, open); refusal != "" || len(calls) != 1 || calls[0].Name != "complete_tasks" {
		t.Fatalf("open: %v %q", calls, refusal)
	}
	if _, refusal := agentPatchTaskCalls("t1", at, done); !strings.Contains(refusal, "completed_at") {
		t.Fatalf("completed: refusal %q", refusal)
	}
	reopen := map[string]json.RawMessage{"completed_at": json.RawMessage("null")}
	if calls, refusal := agentPatchTaskCalls("t1", reopen, done); refusal != "" || len(calls) != 1 || calls[0].Name != "reopen_tasks" {
		t.Fatalf("reopen: %v %q", calls, refusal)
	}
}
