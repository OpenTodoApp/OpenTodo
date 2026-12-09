package sync

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

func TestAgentAccountMembershipAndRoleCeiling(t *testing.T) {
	db, err := store.Open(t.TempDir() + "/test.db")
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	svc := NewService(db)
	ctx := context.Background()

	if _, err := db.ExecContext(ctx, `INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES
		('u-owner','owner@example.com','Owner','hash','owner',1),
		('u-agent','agent+u-agent@agent.local','Chore manager','','member',2)`); err != nil {
		t.Fatalf("seed users: %v", err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO agent_accounts(user_id,owner_id,created_at) VALUES('u-agent','u-owner',2)`); err != nil {
		t.Fatalf("seed agent_accounts: %v", err)
	}

	// Agent account gets no synthetic default workspace.
	agentWS, err := svc.Workspaces(ctx, "u-agent")
	if err != nil {
		t.Fatalf("Workspaces(agent): %v", err)
	}
	if len(agentWS) != 0 {
		t.Fatalf("expected 0 workspaces for agent, got %d", len(agentWS))
	}

	// Owner creates a workspace and tries to add agent as admin -> refused.
	homeName := "Home"
	ws, err := svc.CreateWorkspace(ctx, "u-owner", WorkspaceInput{Name: &homeName})
	if err != nil {
		t.Fatalf("CreateWorkspace: %v", err)
	}
	if _, err := svc.AddWorkspaceMember(ctx, "u-owner", ws.ID, "u-agent", WorkspaceAdmin); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("AddWorkspaceMember(admin) err = %v, want ErrInvalidInput", err)
	}
	if _, err := svc.AddWorkspaceMember(ctx, "u-owner", ws.ID, "u-agent", WorkspaceMember); err != nil {
		t.Fatalf("AddWorkspaceMember(member): %v", err)
	}
	if _, err := svc.SetWorkspaceMemberRole(ctx, "u-owner", ws.ID, "u-agent", WorkspaceAdmin); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("SetWorkspaceMemberRole(admin) err = %v, want ErrInvalidInput", err)
	}

	// Workspace directory marks the agent with kind="agent".
	ownerWS, err := svc.Workspaces(ctx, "u-owner")
	if err != nil {
		t.Fatalf("Workspaces(owner): %v", err)
	}
	foundAgent := false
	for _, w := range ownerWS {
		if w.ID != ws.ID {
			continue
		}
		for _, m := range w.Members {
			if m.UserID == "u-agent" && m.Kind == "agent" {
				foundAgent = true
			}
		}
	}
	if !foundAgent {
		t.Fatalf("expected agent member with kind=agent in workspace directory")
	}

	// Project membership: editor allowed, admin refused.
	_, err = svc.Apply(ctx, "u-owner", []Op{
		{ID: "op1", Device: "dev1", Entity: "project", EntityID: "p1", Field: "name", Value: json.RawMessage(`"Chores"`), TS: 10},
		{ID: "op2", Device: "dev1", Entity: "project", EntityID: "p1", Field: "workspace_id", Value: json.RawMessage(`"` + ws.ID + `"`), TS: 10},
		{ID: "op3", Device: "dev1", Entity: "project", EntityID: "p1", Field: "created_at", Value: json.RawMessage(`10`), TS: 10},
	})
	if err != nil {
		t.Fatalf("create project: %v", err)
	}
	if _, err := svc.AddMember(ctx, "u-owner", "p1", "u-agent", RoleAdmin); !errors.Is(err, ErrInvalidMember) {
		t.Fatalf("AddMember(admin) err = %v, want ErrInvalidMember", err)
	}
	if _, err := svc.AddMember(ctx, "u-owner", "p1", "u-agent", RoleEditor); err != nil {
		t.Fatalf("AddMember(editor): %v", err)
	}
	if _, err := svc.SetMemberRole(ctx, "u-owner", "p1", "u-agent", RoleAdmin); !errors.Is(err, ErrInvalidMember) {
		t.Fatalf("SetMemberRole(admin) err = %v, want ErrInvalidMember", err)
	}

	// Project membership lists agent with kind="agent".
	mems, err := svc.Memberships(ctx, "u-owner")
	if err != nil {
		t.Fatalf("Memberships: %v", err)
	}
	foundProjAgent := false
	for _, m := range mems {
		for _, p := range m.Members {
			if p.UserID == "u-agent" && p.Kind == "agent" {
				foundProjAgent = true
			}
		}
	}
	if !foundProjAgent {
		t.Fatalf("expected agent member with kind=agent in project memberships")
	}
}
