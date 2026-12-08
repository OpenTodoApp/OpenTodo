package a2a_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/a2a"
	"github.com/OpenTodoApp/opentodo/internal/audit"
)

// Spec "Audit": a delegation's end is recorded, and its task text never is.
func TestDelegationEndIsAuditedWithoutTaskText(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	rec := audit.New(e.db, slog.New(slog.NewTextHandler(io.Discard, nil)))
	e.w.Audit = rec
	e.ops.setTask("t1", map[string]any{"title": "Secret plans for Q4", "description": "Do not log this", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	open, _ := e.st.OpenForTask(ctx, "t1")
	e.ag.SetState(open[0].A2ATaskID, a2a.StateCompleted)
	e.advance(time.Hour)
	e.runOnce()

	entries, _, err := rec.List(ctx, audit.Filter{})
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal(entries)
	if !strings.Contains(string(raw), "agent_delegation.closed") {
		t.Fatalf("the delegation's end is not in the audit log: %s", raw)
	}
	if strings.Contains(string(raw), "Secret plans") || strings.Contains(string(raw), "Do not log") {
		t.Fatalf("task text reached the audit log: %s", raw)
	}
}

// Spec "Credentials": a credential never reaches the logs or a stored reason.
func TestCredentialNeverReachesLogsOrStoredErrors(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	const secret = "stored-secret-7f3a"
	var logs bytes.Buffer
	e.w.Log = slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	if err := e.w.Tokens.Set(agent, secret); err != nil {
		t.Fatal(err)
	}
	// The agent refuses the stored credential, so every send and poll fails.
	e.ag.Token = "the-agent-expects-another"
	e.ops.setTask("t1", map[string]any{"title": "Book the dentist", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	e.advance(time.Hour)
	e.runOnce()

	open, _ := e.st.OpenForTask(ctx, "t1")
	if len(open) != 1 || open[0].LastError == "" {
		t.Fatalf("want one open delegation with a reason, got %+v", open)
	}
	if strings.Contains(open[0].LastError, secret) || strings.Contains(logs.String(), secret) {
		t.Fatalf("the credential leaked: reason %q, logs %q", open[0].LastError, logs.String())
	}
}
