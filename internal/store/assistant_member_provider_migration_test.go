package store

import (
	"context"
	"fmt"
	"testing"
)

// TestMigrationAssistantMemberProvider (assistant-member-provider) upgrades a
// database at the previous version, runs the migration body again, and
// checks both tables and their cascades on account deletion.
func TestMigrationAssistantMemberProvider(t *testing.T) {
	ctx := context.Background()
	name, version := migrationFile(t, "_assistant_member_provider.sql")
	db := openTest(t)
	for _, tbl := range []string{"assistant_member_provider", "assistant_usage_own_key"} {
		if _, err := db.ExecContext(ctx, "DROP TABLE "+tbl); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := db.ExecContext(ctx, fmt.Sprintf("PRAGMA user_version = %d", version-1)); err != nil {
		t.Fatal(err)
	}
	if err := Migrate(ctx, db); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		rerunMigration(t, db, name)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO users(id,email,password_hash,role,created_at) VALUES('u1','a@example.com','h','member',1);
		INSERT INTO assistant_member_provider(user_id,provider,model,updated_at) VALUES('u1','openai','gpt-x',1);
		INSERT INTO assistant_usage_own_key(user_id,month,input_tokens,output_tokens,turns) VALUES('u1','2026-10',10,20,1);`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `DELETE FROM users WHERE id = 'u1'`); err != nil {
		t.Fatal(err)
	}
	var n int
	_ = db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM assistant_member_provider) + (SELECT COUNT(*) FROM assistant_usage_own_key)`).Scan(&n)
	if n != 0 {
		t.Fatalf("rows left after account deletion: %d", n)
	}
}
