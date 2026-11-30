package store

import (
	"context"
	"fmt"
	"testing"
)

// TestMigrationAssistantTables upgrades a database at the previous version,
// runs the migration body again, and checks both tables and their cascades.
func TestMigrationAssistantTables(t *testing.T) {
	ctx := context.Background()
	db := openTest(t)
	name, version := migrationFile(t, "_assistant.sql")
	for _, tbl := range []string{"assistant_usage", "assistant_consent"} {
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
		INSERT INTO assistant_usage(user_id,month,input_tokens,output_tokens,turns) VALUES('u1','2026-10',10,20,1);
		INSERT INTO assistant_consent(user_id,accepted_at,disclosure_version,provider) VALUES('u1',1,1,'anthropic');`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `DELETE FROM users WHERE id = 'u1'`); err != nil {
		t.Fatal(err)
	}
	var n int
	_ = db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM assistant_usage) + (SELECT COUNT(*) FROM assistant_consent)`).Scan(&n)
	if n != 0 {
		t.Fatalf("rows left after account deletion: %d", n)
	}
}
