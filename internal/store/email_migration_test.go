package store

import (
	"context"
	"strconv"
	"testing"
)

// TestMigrationEmail opens a database from before the email-to-task change:
// email_inboxes and email_receipts appear, existing data is kept, the migration
// can run again, and deleting an account removes its rows.
func TestMigrationEmail(t *testing.T) {
	ctx := context.Background()
	name, version := migrationFile(t, "_email.sql")
	dir := t.TempDir()
	db, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	execAll(t, db,
		"DROP TABLE email_inboxes",
		"DROP TABLE email_receipts",
		"PRAGMA user_version = "+strconv.Itoa(version-1),
		`INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES('u1','a@b.c','','x','member',1)`)
	db.Close()
	db, err = Open(dir)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer db.Close()
	var v int
	if err := db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&v); err != nil || v != LatestVersion() {
		t.Fatalf("user_version = %d, want %d (%v)", v, LatestVersion(), err)
	}
	execAll(t, db,
		`INSERT INTO email_inboxes(user_id,secret,created_at) VALUES('u1','abc',1)`,
		`INSERT INTO email_receipts(user_id,message_id,received_at) VALUES('u1','<m@x>',1)`)
	rerunMigration(t, db, name)
	if _, err := db.ExecContext(ctx, `DELETE FROM users WHERE id = 'u1'`); err != nil {
		t.Fatal(err)
	}
	var n int
	_ = db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM email_inboxes) + (SELECT COUNT(*) FROM email_receipts)`).Scan(&n)
	if n != 0 {
		t.Fatal("email rows outlive the account")
	}
}
