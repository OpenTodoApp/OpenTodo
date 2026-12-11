package auth

import (
	"context"
	"database/sql"
	"errors"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

func newTestAuthService(t *testing.T) *Service {
	t.Helper()
	db, err := store.Open(t.TempDir() + "/test.db")
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return NewService(db, time.Hour, true)
}

func TestAgentAccountLifecycleAndAuth(t *testing.T) {
	svc := newTestAuthService(t)
	ctx := context.Background()

	owner, err := svc.Register(ctx, "owner@example.com", "Owner", "password-1234", "")
	if err != nil {
		t.Fatalf("register owner: %v", err)
	}
	other, err := svc.Register(ctx, "other@example.com", "Other", "password-1234", "")
	if err != nil {
		t.Fatalf("register other: %v", err)
	}

	// Create agent account.
	ag, err := svc.CreateAgent(ctx, owner.ID, "Chore manager")
	if err != nil {
		t.Fatalf("CreateAgent: %v", err)
	}
	if ag.Kind != AccountKindAgent || ag.OwnerID != owner.ID || ag.Name != "Chore manager" {
		t.Fatalf("unexpected agent: %+v", ag)
	}
	if ok, err := svc.IsAgentAccount(ctx, ag.ID); err != nil || !ok {
		t.Fatalf("IsAgentAccount = %v, %v", ok, err)
	}
	if oid, err := svc.AgentOwnerID(ctx, ag.ID); err != nil || oid != owner.ID {
		t.Fatalf("AgentOwnerID = %q, %v", oid, err)
	}

	// Invalid names refused.
	if _, err := svc.CreateAgent(ctx, owner.ID, "   "); !errors.Is(err, ErrInvalidAgentName) {
		t.Fatalf("empty name err = %v, want ErrInvalidAgentName", err)
	}

	// Password login and password reset refused for agent account.
	if _, err := svc.Authenticate(ctx, agentEmail(ag.ID), "anything"); err == nil {
		t.Fatal("expected Authenticate to fail for agent account")
	}
	if u, pr, _, err := svc.RequestPasswordReset(ctx, agentEmail(ag.ID)); err != nil || u != nil || pr != nil {
		t.Fatalf("expected nil RequestPasswordReset for agent, got u=%v pr=%v err=%v", u, pr, err)
	}

	// Other user cannot manage owner's agent.
	if _, err := svc.RenameAgent(ctx, other.ID, ag.ID, "Hijack"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("other rename err = %v, want ErrNotFound", err)
	}

	// Mint token and authenticate with it.
	tok, secret, err := svc.CreateAgentToken(ctx, owner.ID, ag.ID, "Home runner", nil)
	if err != nil {
		t.Fatalf("CreateAgentToken: %v", err)
	}
	if tok.Scope != ScopeAgent {
		t.Fatalf("token scope = %q, want %q", tok.Scope, ScopeAgent)
	}
	u, info, err := svc.UserByTokenInfo(ctx, secret)
	if err != nil || u.ID != ag.ID || info.Scope != ScopeAgent {
		t.Fatalf("UserByTokenInfo = %+v %+v %v", u, info, err)
	}

	// Disable immediately revokes token access; reactivate restores it.
	if _, err := svc.DisableAgent(ctx, owner.ID, ag.ID); err != nil {
		t.Fatalf("DisableAgent: %v", err)
	}
	if _, _, err := svc.UserByTokenInfo(ctx, secret); !errors.Is(err, ErrNotFound) {
		t.Fatalf("disabled agent token err = %v, want ErrNotFound", err)
	}
	if _, err := svc.ReactivateAgent(ctx, owner.ID, ag.ID); err != nil {
		t.Fatalf("ReactivateAgent: %v", err)
	}
	if u, _, err := svc.UserByTokenInfo(ctx, secret); err != nil || u.ID != ag.ID {
		t.Fatalf("reactivated agent token = %+v, %v", u, err)
	}

	// Rename and list.
	if _, err := svc.RenameAgent(ctx, owner.ID, ag.ID, "House chores"); err != nil {
		t.Fatalf("RenameAgent: %v", err)
	}
	list, err := svc.ListAgents(ctx, owner.ID)
	if err != nil || len(list) != 1 || list[0].Name != "House chores" {
		t.Fatalf("ListAgents = %+v, %v", list, err)
	}

	// Member limit counts active agents, not disabled ones.
	svc.SetMemberLimit(3) // owner + other + ag = 3
	if _, err := svc.CreateAgent(ctx, owner.ID, "Email assistant"); !errors.Is(err, ErrMemberLimit) {
		t.Fatalf("expected ErrMemberLimit, got %v", err)
	}
	if _, err := svc.DisableAgent(ctx, owner.ID, ag.ID); err != nil {
		t.Fatalf("DisableAgent: %v", err)
	}
	ag2, err := svc.CreateAgent(ctx, owner.ID, "Email assistant")
	if err != nil {
		t.Fatalf("CreateAgent after disable: %v", err)
	}
	if _, err := svc.ReactivateAgent(ctx, owner.ID, ag.ID); !errors.Is(err, ErrMemberLimit) {
		t.Fatalf("expected ErrMemberLimit on reactivate, got %v", err)
	}

	// Deleting agent runs beforeDelete and removes it.
	var deletedIDs []string
	svc.SetBeforeDelete(func(_ context.Context, _ *sql.Tx, userID string) ([]string, error) {
		deletedIDs = append(deletedIDs, userID)
		return nil, nil
	})
	if _, err := svc.DeleteAgent(ctx, owner.ID, ag2.ID); err != nil {
		t.Fatalf("DeleteAgent: %v", err)
	}
	if len(deletedIDs) != 1 || deletedIDs[0] != ag2.ID {
		t.Fatalf("beforeDelete called with %v, want [%s]", deletedIDs, ag2.ID)
	}

	// Deleting human owner cascades to owned agents.
	svc.SetMemberLimit(0)
	otherAgent, err := svc.CreateAgent(ctx, other.ID, "Other bot")
	if err != nil {
		t.Fatalf("CreateAgent for other: %v", err)
	}
	deletedIDs = nil
	if _, err := svc.DeleteUser(ctx, owner.ID, other.ID, other.Email); err != nil {
		t.Fatalf("DeleteUser(other): %v", err)
	}
	if ok, err := svc.IsAgentAccount(ctx, otherAgent.ID); err != nil || ok {
		t.Fatalf("expected cascaded delete of otherAgent, ok=%v err=%v", ok, err)
	}
	if len(deletedIDs) != 2 || deletedIDs[0] != otherAgent.ID || deletedIDs[1] != other.ID {
		t.Fatalf("beforeDelete order = %v, want [%s %s]", deletedIDs, otherAgent.ID, other.ID)
	}
}

// Deactivating a person stops what they handed out: their agent accounts are
// disabled and the agents' tokens no longer resolve.
func TestDeactivateOwnerDisablesTheirAgents(t *testing.T) {
	svc := newTestAuthService(t)
	ctx := context.Background()
	admin, err := svc.Register(ctx, "admin@example.com", "Admin", "password-1234", "")
	if err != nil {
		t.Fatal(err)
	}
	member, err := svc.Register(ctx, "member@example.com", "Member", "password-1234", "")
	if err != nil {
		t.Fatal(err)
	}
	ag, err := svc.CreateAgent(ctx, member.ID, "Chore manager")
	if err != nil {
		t.Fatal(err)
	}
	_, secret, err := svc.CreateAgentToken(ctx, member.ID, ag.ID, "runner", nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := svc.UserByTokenInfo(ctx, secret); err != nil {
		t.Fatalf("token before deactivation: %v", err)
	}
	if _, err := svc.Deactivate(ctx, admin.ID, member.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, err := svc.UserByTokenInfo(ctx, secret); !errors.Is(err, ErrNotFound) {
		t.Fatalf("agent token after its owner was deactivated: err = %v, want ErrNotFound", err)
	}
	agents, err := svc.ListAgents(ctx, member.ID)
	if err != nil || len(agents) != 1 || agents[0].DisabledAt == nil {
		t.Fatalf("agents after deactivation = %+v, %v; want one disabled", agents, err)
	}
}
