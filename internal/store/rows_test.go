package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"testing"
)

func TestAppendRows(t *testing.T) {
	db := openTest(t)
	ctx := context.Background()
	execAll(t, db, `CREATE TABLE t(n INTEGER)`, `INSERT INTO t(n) VALUES (1), (2), (3)`)
	scanInt := func(r *sql.Rows, n *int) error { return r.Scan(n) }

	got, err := AppendRows(ctx, db, nil, scanInt, `SELECT n FROM t WHERE n > ? ORDER BY n`, 1)
	if err != nil || len(got) != 2 || got[0] != 2 || got[1] != 3 {
		t.Fatalf("rows = %v, %v; want [2 3]", got, err)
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

	boom := errors.New("boom")
	if got, err := AppendRows(ctx, db, nil, func(*sql.Rows, *int) error { return boom }, `SELECT n FROM t`); !errors.Is(err, boom) || got != nil {
		t.Fatalf("scan error = %v, %v; want nil, boom", got, err)
	}
	if _, err := AppendRows(ctx, db, nil, scanInt, `SELECT nope FROM t`); err == nil {
		t.Fatal("query error = nil")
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
