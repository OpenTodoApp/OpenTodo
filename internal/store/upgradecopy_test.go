package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// olderDatabase makes a data directory whose database is one migration behind
// and holds one marked row, still in the write-ahead log of an open connection.
func olderDatabase(t *testing.T, schema int) (dir string, old *sql.DB) {
	t.Helper()
	dir = t.TempDir()
	db, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{
		`CREATE TABLE upgrade_marker (v TEXT)`,
		`INSERT INTO upgrade_marker VALUES ('kept')`,
		fmt.Sprintf(`PRAGMA user_version = %d`, schema),
	} {
		if _, err := db.Exec(q); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() { db.Close() })
	return dir, db
}

func at(day int) func() time.Time {
	return func() time.Time { return time.Date(2026, 12, day, 10, 0, 0, 0, time.UTC) }
}

func copyNames(t *testing.T, dir string) []string {
	t.Helper()
	copies, err := upgradeCopies(dir)
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, c := range copies {
		out = append(out, c.Name)
	}
	return out
}

func schemaOf(t *testing.T, path string) (int, string) {
	t.Helper()
	db, err := OpenFile(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	v, err := schemaVersion(context.Background(), db)
	if err != nil {
		t.Fatal(err)
	}
	var marker string
	if err := db.QueryRow(`SELECT v FROM upgrade_marker`).Scan(&marker); err != nil {
		t.Fatal(err)
	}
	return v, marker
}

func TestUpgradeCopiesTheDatabaseFirst(t *testing.T) {
	latest := LatestVersion()
	dir, _ := olderDatabase(t, latest-1)
	db, err := OpenWith(dir, OpenOptions{Now: at(1)})
	if err != nil && !strings.Contains(err.Error(), "apply migration") {
		t.Fatal(err)
	}
	if db != nil {
		db.Close()
	}
	want := fmt.Sprintf("opentodo.db.pre-upgrade-%d-20261201-100000", latest-1)
	if got := copyNames(t, dir); len(got) != 1 || got[0] != want {
		t.Fatalf("copies = %v, want %s", got, want)
	}
	path := filepath.Join(dir, want)
	if v, marker := schemaOf(t, path); v != latest-1 || marker != "kept" {
		t.Fatalf("the copy has schema %d and marker %q", v, marker)
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("copy mode %v, want 0600", info.Mode().Perm())
	}
	if _, err := os.Stat(filepath.Join(dir, upgradeCopyPartial)); !os.IsNotExist(err) {
		t.Fatalf("a partial copy is left behind: %v", err)
	}
}

func TestNoCopyWithoutAnUpgrade(t *testing.T) {
	dir := t.TempDir()
	for range 2 { // a new database, then a normal restart
		db, err := Open(dir)
		if err != nil {
			t.Fatal(err)
		}
		db.Close()
	}
	if got := copyNames(t, dir); len(got) != 0 {
		t.Fatalf("copies = %v, want none", got)
	}
}

func TestUpgradeRefusedWithoutRoomForTheCopy(t *testing.T) {
	latest := LatestVersion()
	dir, old := olderDatabase(t, latest-1)
	full := func(string) (uint64, bool, error) { return 1 << 20, true, nil }
	_, err := OpenWith(dir, OpenOptions{freeSpace: full})
	if !errors.Is(err, ErrUpgradeCopy) || !strings.Contains(err.Error(), "not enough free disk space") || !strings.Contains(err.Error(), "OPENTODO_UPGRADE_COPY=off") {
		t.Fatalf("err = %v", err)
	}
	if v, _ := schemaVersion(context.Background(), old); v != latest-1 {
		t.Fatalf("schema %d: the database was migrated anyway", v)
	}
	if got := copyNames(t, dir); len(got) != 0 {
		t.Fatalf("copies = %v", got)
	}
	// Turned off: no copy, no space check.
	db, err := OpenWith(dir, OpenOptions{NoUpgradeCopy: true, freeSpace: full})
	if errors.Is(err, ErrUpgradeCopy) {
		t.Fatal(err)
	}
	if db != nil {
		db.Close()
	}
	if got := copyNames(t, dir); len(got) != 0 {
		t.Fatalf("copies = %v with the copy off", got)
	}
}

// A failing upgrade that a restart policy tries again and again keeps the copy
// of the version that worked, even when some migrations were applied.
func TestRetriesKeepTheCopyOfTheWorkingVersion(t *testing.T) {
	ctx := context.Background()
	dir, db := olderDatabase(t, 50)
	made := func(schema, day int) {
		t.Helper()
		if err := copyBeforeUpgrade(ctx, dir, db, schema, OpenOptions{Now: at(day)}); err != nil {
			t.Fatal(err)
		}
	}
	made(40, 1) // an earlier upgrade
	made(50, 2)
	for day := 3; day < 8; day++ {
		made(51, day) // half-migrated, restarting
	}
	want := []string{"opentodo.db.pre-upgrade-51-20261207-100000", "opentodo.db.pre-upgrade-50-20261202-100000"}
	if got := copyNames(t, dir); strings.Join(got, " ") != strings.Join(want, " ") {
		t.Fatalf("copies = %v, want %v", got, want)
	}
}

func TestPartialCopyIsReplaced(t *testing.T) {
	dir, db := olderDatabase(t, 50)
	if err := os.WriteFile(filepath.Join(dir, upgradeCopyPartial), []byte("cut off by a crash"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := copyBeforeUpgrade(context.Background(), dir, db, 50, OpenOptions{Now: at(1)}); err != nil {
		t.Fatal(err)
	}
	if got := copyNames(t, dir); len(got) != 1 {
		t.Fatalf("copies = %v", got)
	}
}

func TestNewerDatabaseIsRefused(t *testing.T) {
	latest := LatestVersion()
	dir, db := olderDatabase(t, latest)
	if err := copyBeforeUpgrade(context.Background(), dir, db, latest, OpenOptions{Now: at(1)}); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(fmt.Sprintf(`PRAGMA user_version = %d`, latest+2)); err != nil {
		t.Fatal(err)
	}
	_, err := Open(dir)
	if !errors.Is(err, ErrNewerDatabase) {
		t.Fatalf("err = %v, want ErrNewerDatabase", err)
	}
	for _, want := range []string{fmt.Sprint(latest + 2), fmt.Sprint(latest), "opentodo restore --data-dir " + dir + " " + filepath.Join(dir, copyNames(t, dir)[0])} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("%q does not name %q", err, want)
		}
	}
}

// Two servers started at once on one data directory: one copies and migrates,
// the other waits and finds the work done.
func TestConcurrentUpgradesMakeOneCopy(t *testing.T) {
	latest := LatestVersion()
	dir, old := olderDatabase(t, latest)
	if _, err := old.Exec(fmt.Sprintf(`PRAGMA user_version = %d`, latest-1)); err != nil {
		t.Fatal(err)
	}
	release, err := lockUpgrade(context.Background(), dir)
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	errs := make([]error, 2)
	for i := range errs {
		wg.Go(func() {
			db, err := Open(dir)
			if db != nil {
				db.Close()
			}
			errs[i] = err
		})
	}
	// The process that held the lock finishes the migration.
	time.Sleep(50 * time.Millisecond)
	if _, err := old.Exec(fmt.Sprintf(`PRAGMA user_version = %d`, latest)); err != nil {
		t.Fatal(err)
	}
	release()
	wg.Wait()
	if err := errors.Join(errs...); err != nil {
		t.Fatal(err)
	}
	if got := copyNames(t, dir); len(got) != 0 {
		t.Fatalf("a waiting process copied a database that was already migrated: %v", got)
	}
}
