package store

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

func TestAppendRows(t *testing.T) {
	db := openTest(t)
	ctx := context.Background()
	execAll(t, db, `CREATE TABLE t(n INTEGER)`, `INSERT INTO t(n) VALUES (1), (2), (3)`)
	scanInt := func(row Scanner) (n int, err error) { err = row.Scan(&n); return n, err }

	got, err := AppendRows(ctx, db, nil, scanInt, `SELECT n FROM t WHERE n > ? ORDER BY n`, 1)
	if err != nil || len(got) != 2 || got[0] != 2 || got[1] != 3 {
		t.Fatalf("rows = %v, %v; want [2 3]", got, err)
	}
	ids, err := AppendRows(ctx, db, []string{"0"}, ScanString, `SELECT CAST(n AS TEXT) FROM t ORDER BY n`)
	if err != nil || len(ids) != 4 || ids[0] != "0" || ids[3] != "3" {
		t.Fatalf("appended ids = %v, %v; want [0 1 2 3]", ids, err)
	}

	// dst decides the empty result: nil encodes as null, []T{} as [].
	none, err := AppendRows(ctx, db, nil, scanInt, `SELECT n FROM t WHERE n > 9`)
	if err != nil || none != nil {
		t.Fatalf("nil dst = %#v, %v; want nil", none, err)
	}
	empty, err := AppendRows(ctx, db, []int{}, scanInt, `SELECT n FROM t WHERE n > 9`)
	if b, _ := json.Marshal(empty); err != nil || string(b) != "[]" {
		t.Fatalf("empty dst = %s, %v; want []", b, err)
	}

	// Every error returns nil: the query's, a scan's and the iteration's.
	boom := errors.New("boom")
	if got, err := AppendRows(ctx, db, []int{}, func(Scanner) (int, error) { return 0, boom }, `SELECT n FROM t`); !errors.Is(err, boom) || got != nil {
		t.Fatalf("scan error = %v, %v; want nil, boom", got, err)
	}
	if got, err := AppendRows(ctx, db, []int{}, scanInt, `SELECT nope FROM t`); err == nil || got != nil {
		t.Fatalf("query error = %v, %v; want nil, an error", got, err)
	}
	// abs() of the smallest integer fails when SQLite steps to row 3, after
	// rows 1 and 2 were scanned: rows.Err, not a scan error.
	got, err = AppendRows(ctx, db, []int{}, scanInt, `SELECT CASE WHEN n < 3 THEN n ELSE abs(-9223372036854775807 - 1) END FROM t ORDER BY n`)
	if err == nil || got != nil {
		t.Fatalf("iteration error = %v, %v; want nil, an error", got, err)
	}

	// The rows are closed on return: a transaction can write right after.
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback() // one connection: the queries above must come first
	if _, err := AppendRows(ctx, tx, nil, scanInt, `SELECT n FROM t`); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM t`); err != nil {
		t.Fatal(err)
	}
}

func TestStringSet(t *testing.T) {
	db := openTest(t)
	ctx := context.Background()
	execAll(t, db, `CREATE TABLE t(id TEXT)`, `INSERT INTO t(id) VALUES ('a'), ('b'), ('a')`)

	got, err := StringSet(ctx, db, `SELECT id FROM t WHERE id != ?`, "z")
	if err != nil || len(got) != 2 || !got["a"] || !got["b"] {
		t.Fatalf("set = %v, %v; want {a b}", got, err)
	}
	none, err := StringSet(ctx, db, `SELECT id FROM t WHERE id = 'z'`)
	if err != nil || none == nil || len(none) != 0 {
		t.Fatalf("no rows = %#v, %v; want an empty set", none, err)
	}
	if got, err := StringSet(ctx, db, `SELECT nope FROM t`); err == nil || got != nil {
		t.Fatalf("query error = %v, %v; want nil, an error", got, err)
	}
}
