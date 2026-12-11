package agenttools

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/store"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestAgentAccountCapabilityCeiling(t *testing.T) {
	db, err := store.Open(t.TempDir() + "/test.db")
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	r := New(opsync.NewService(db), Options{})

	c := Caller{
		UserID:            "u-agent",
		TokenID:           "tok-1",
		Scope:             ScopeAgent,
		OwnerAllowsWrites: true,
		UserAllowsWrites:  true,
		IsAgentAccount:    true,
	}

	defs := r.Definitions(c)
	seen := map[string]bool{}
	for _, d := range defs {
		seen[d.Name] = true
		if d.Kind == KindWrite && !agentAccountAllowedWrites[d.Name] {
			t.Fatalf("disallowed write tool %q offered to agent account", d.Name)
		}
	}
	if !seen["create_tasks"] || !seen["add_comment"] {
		t.Fatalf("expected create_tasks and add_comment to be offered")
	}
	if seen["create_project"] || seen["create_label"] {
		t.Fatalf("expected create_project and create_label to be hidden from agent account")
	}

	_, err = r.Call(context.Background(), c, "create_project", json.RawMessage(`{"name":"Nope"}`))
	var te *ToolError
	if !errors.As(err, &te) || te.Code != "forbidden" {
		t.Fatalf("Call(create_project) err = %v, want ToolError forbidden", err)
	}
}
