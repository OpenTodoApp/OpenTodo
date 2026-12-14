package store

import (
	"context"
	"testing"
)

// TestMigrationA2ADispatch checks the A2A tables, compatibility default for a
// connection upgraded from before binding metadata existed, uniqueness of open
// delegations and cascade deletion with the agent.
func TestMigrationA2ADispatch(t *testing.T) {
	db := openTest(t)
	ctx := context.Background()

	for _, name := range []string{"a2a_delegations_due", "a2a_delegations_agent", "a2a_delegations_open"} {
		var got string
		if err := db.QueryRowContext(ctx, "SELECT name FROM sqlite_master WHERE type='index' AND name=?", name).Scan(&got); err != nil {
			t.Fatalf("index %s missing: %v", name, err)
		}
	}

	execAll(t, db,
		`INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES
		('u-agent','agent+u-agent@agent.local','Chore manager','!','member',2)`,
		`INSERT INTO a2a_connections(agent_user_id,card_url,endpoint_url,created_at) VALUES ('u-agent','https://a.example/card','https://a.example/a2a',2)`,
		`INSERT INTO a2a_delegations(id,agent_user_id,task_id,next_due_at,opened_at) VALUES ('m1','u-agent','t1',1,1)`,
	)
	// Simulate a database whose A2A connection predates the late column. Adding
	// it again must preserve the connection and give it the HTTP+JSON default.
	if _, err := db.ExecContext(ctx, `ALTER TABLE a2a_connections DROP COLUMN protocol_binding`); err != nil {
		t.Fatalf("simulate pre-binding connection schema: %v", err)
	}
	if err := addColumns(ctx, db, lateColumns); err != nil {
		t.Fatalf("add late columns: %v", err)
	}
	if err := addColumns(ctx, db, lateColumns); err != nil {
		t.Fatalf("re-run late columns: %v", err)
	}
	var binding string
	if err := db.QueryRowContext(ctx, `SELECT protocol_binding FROM a2a_connections WHERE agent_user_id='u-agent'`).Scan(&binding); err != nil {
		t.Fatalf("read migrated A2A binding: %v", err)
	}
	if binding != "HTTP+JSON" {
		t.Fatalf("migrated connection binding = %q, want the HTTP+JSON compatibility default", binding)
	}

	// A second open delegation for the same agent and task is refused...
	if _, err := db.ExecContext(ctx, `INSERT INTO a2a_delegations(id,agent_user_id,task_id,next_due_at,opened_at) VALUES ('m2','u-agent','t1',1,1)`); err == nil {
		t.Fatal("expected a duplicate open delegation to be refused")
	}
	// ...but once the first is closed, a new one may be queued.
	execAll(t, db,
		`UPDATE a2a_delegations SET closed_at = 5 WHERE id = 'm1'`,
		`INSERT INTO a2a_delegations(id,agent_user_id,task_id,next_due_at,opened_at) VALUES ('m2','u-agent','t1',1,6)`,
	)

	execAll(t, db, `DELETE FROM users WHERE id = 'u-agent'`)
	var n int
	if err := db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM a2a_connections) + (SELECT COUNT(*) FROM a2a_delegations)`).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("expected cascade delete with the agent account, %d rows remain", n)
	}
}
