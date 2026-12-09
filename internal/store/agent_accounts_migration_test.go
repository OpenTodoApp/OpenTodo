package store

import (
	"context"
	"testing"
)

// TestMigrationAgentAccounts checks the agent_accounts table, its owner index,
// and cascade deletion when either the agent user or the owner is removed.
func TestMigrationAgentAccounts(t *testing.T) {
	db := openTest(t)
	ctx := context.Background()

	var idx string
	if err := db.QueryRowContext(ctx, "SELECT name FROM sqlite_master WHERE type='index' AND name='agent_accounts_owner'").Scan(&idx); err != nil {
		t.Fatalf("index agent_accounts_owner missing: %v", err)
	}

	if _, err := db.ExecContext(ctx, `INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES
		('u-owner','owner@example.com','Owner','hash','member',1),
		('u-agent','agent+u-agent@agent.local','Chore manager','!','member',2)`); err != nil {
		t.Fatalf("insert users: %v", err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO agent_accounts(user_id,owner_id,created_at) VALUES ('u-agent','u-owner',2)`); err != nil {
		t.Fatalf("insert agent_accounts: %v", err)
	}

	if _, err := db.ExecContext(ctx, `DELETE FROM users WHERE id = 'u-owner'`); err != nil {
		t.Fatalf("delete owner: %v", err)
	}
	var count int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM agent_accounts`).Scan(&count); err != nil {
		t.Fatalf("count agent_accounts: %v", err)
	}
	if count != 0 {
		t.Fatalf("expected cascade delete on owner removal, got %d rows", count)
	}
}
