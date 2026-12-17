package store

import (
	"context"
	"strconv"
	"testing"
)

// TestMigrationDeviceCalendars opens a database from before device-calendars:
// calendar_device_sources appears, an existing subscription reads back
// unchanged, the migration can run again, and deleting a subscription removes
// its device source.
func TestMigrationDeviceCalendars(t *testing.T) {
	ctx := context.Background()
	name, version := migrationFile(t, "_device_calendars.sql")
	dir := t.TempDir()
	db, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	execAll(t, db,
		"DROP TABLE calendar_device_sources",
		"PRAGMA user_version = "+strconv.Itoa(version-1),
		`INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES('u1','a@b.c','','x','member',1)`,
		`INSERT INTO calendar_subscriptions(id,user_id,url,name,interval_seconds,next_fetch_at,created_at,updated_at)
			VALUES('s1','u1','https://cal.example/a.ics','Team',3600,1,1,1)`)
	db.Close()
	db, err = Open(dir)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer db.Close()
	var url string
	if err := db.QueryRowContext(ctx, `SELECT url FROM calendar_subscriptions WHERE id = 's1'`).Scan(&url); err != nil || url != "https://cal.example/a.ics" {
		t.Fatalf("subscription lost: %q %v", url, err)
	}
	execAll(t, db, `INSERT INTO calendar_device_sources(subscription_id,user_id,device_id,device_calendar_id) VALUES('s1','u1','d1','c1')`)
	rerunMigration(t, db, name)
	execAll(t, db, `DELETE FROM calendar_subscriptions WHERE id = 's1'`)
	var n int
	_ = db.QueryRowContext(ctx, `SELECT COUNT(*) FROM calendar_device_sources`).Scan(&n)
	if n != 0 {
		t.Fatal("a device source outlives its subscription")
	}
}
