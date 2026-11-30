package store

import (
	"context"
	"strconv"
	"testing"
)

// TestMigrationCaldavOrphans opens a database from before harden-server-edges
// that holds a caldav_resources row for a purged task: the row is removed, the
// row of a live task is kept, and the migration can run again.
func TestMigrationCaldavOrphans(t *testing.T) {
	ctx := context.Background()
	name, version := migrationFile(t, "_caldav_orphans.sql")
	dir := t.TempDir()
	db, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	execAll(t, db,
		"PRAGMA user_version = "+strconv.Itoa(version-1),
		// The table as it was before 0048 (one row per task).
		"DROP TABLE caldav_resources",
		"CREATE TABLE caldav_resources (task_id TEXT PRIMARY KEY, name TEXT NOT NULL, uid TEXT NOT NULL)",
		`INSERT INTO users(id,email,name,password_hash,created_at) VALUES('u1','u1@example.com','u1','h',1)`,
		`INSERT INTO scope_fields(scope_id,entity,entity_id,field,value,ts,device) VALUES('user:u1','task','live','title','"x"',1,'A')`,
		`INSERT INTO caldav_resources(task_id,name,uid) VALUES('live','a.ics','a'),('purged','b.ics','b')`)
	db.Close()
	db, err = Open(dir)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer db.Close()
	var ids string
	if err := db.QueryRowContext(ctx, `SELECT group_concat(task_id) FROM caldav_resources`).Scan(&ids); err != nil || ids != "live" {
		t.Fatalf("caldav_resources = %q (%v), want only the live task", ids, err)
	}
	rerunMigration(t, db, name)
}
