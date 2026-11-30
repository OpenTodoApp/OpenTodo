package store

import (
	"context"
	"database/sql"
	"strings"
	"testing"
)

// openTest opens a migrated database in a temporary directory, closed with the test.
func openTest(t *testing.T) *sql.DB {
	t.Helper()
	db, err := Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}

// execAll runs queries in order and fails the test on the first error.
func execAll(t *testing.T, db *sql.DB, queries ...string) {
	t.Helper()
	for _, q := range queries {
		if _, err := db.ExecContext(context.Background(), q); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
	}
}

// migrationFile returns the embedded migration whose name ends in suffix and
// its version: numbers are assigned at merge time, so it is found by name.
func migrationFile(t *testing.T, suffix string) (string, int) {
	t.Helper()
	names, err := migrationNames()
	if err != nil {
		t.Fatal(err)
	}
	for _, m := range names {
		if strings.HasSuffix(m.name, suffix) {
			return m.name, m.version
		}
	}
	t.Fatalf("no *%s migration embedded", suffix)
	return "", 0
}

// rerunMigration applies an embedded migration again, as a renumbered file
// would be: it must be idempotent.
func rerunMigration(t *testing.T, db *sql.DB, name string) {
	t.Helper()
	body, err := migrations.ReadFile("migrations/" + name)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(context.Background(), string(body)); err != nil {
		t.Fatalf("re-run %s: %v", name, err)
	}
}
