package store

import (
	"context"
	"strconv"
	"testing"
)

// TestMigrationsApplyPurges opens a database from before the trash change: the
// purges table appears, existing data is kept, and the migration can run again.
func TestMigrationsApplyPurges(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	db, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	name, version := migrationFile(t, "_trash.sql")
	execAll(t, db,
		"DROP TABLE purges",
		"PRAGMA user_version = "+strconv.Itoa(version-1),
		"INSERT INTO ops(user_id,op_id,entity,entity_id,field,value,ts,device,received_at) VALUES('u1','o1','task','t1','title','\"x\"',1,'d',1)")
	db.Close()
	db, err = Open(dir)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer db.Close()
	var got int
	if err := db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&got); err != nil || got < version {
		t.Fatalf("user_version = %d (%v), want >= %d", got, err, version)
	}
	if _, err := db.ExecContext(ctx, "INSERT INTO purges(seq,user_id,scope_id,entity,entity_id,purged_at) VALUES(5,'u1','user:u1','task','t1',1)"); err != nil {
		t.Fatalf("purges after migrating: %v", err)
	}
	var n int
	if err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM ops").Scan(&n); err != nil || n != 1 {
		t.Fatalf("existing ops lost: %d %v", n, err)
	}
	rerunMigration(t, db, name)
	if err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM purges").Scan(&n); err != nil || n != 1 {
		t.Fatalf("marker lost on re-run: %d %v", n, err)
	}
}
