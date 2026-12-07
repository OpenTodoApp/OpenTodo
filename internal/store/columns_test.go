package store

import (
	"context"
	"database/sql"
	"testing"
)

// Every late column exists with its definition, the step can run again, and
// the routines-ai-step tables are there.
func TestLateColumns(t *testing.T) {
	db := openTest(t)
	if err := addColumns(context.Background(), db, lateColumns); err != nil {
		t.Fatalf("second run: %v", err)
	}
	for _, c := range lateColumns {
		var n int
		if err := db.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ? AND instr(sql, ?) > 0`, c.table, c.name+" "+c.def).Scan(&n); err != nil || n != 1 {
			t.Fatalf("%s.%s %s: %d %v", c.table, c.name, c.def, n, err)
		}
	}
	for _, tbl := range []string{"routine_proposals", "rule_ai_usage", "assistant_usage_routines"} {
		var n int
		if err := db.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?`, tbl).Scan(&n); err != nil || n != 1 {
			t.Fatalf("table %s: %d %v", tbl, n, err)
		}
	}
}

// oldDatabase is a migrated database after queries that take it back to an
// older shape, with the late columns then added twice.
func oldDatabase(t *testing.T, queries ...string) *sql.DB {
	t.Helper()
	db := openTest(t)
	execAll(t, db, queries...)
	for i := range 2 {
		if err := addColumns(context.Background(), db, lateColumns); err != nil {
			t.Fatalf("run %d: %v", i, err)
		}
	}
	return db
}

// routines-engine 2.9: rule runs written before the routine columns read
// with their defaults (run id from the row, source from the key, one step).
func TestMigrateRoutineRunsOldRows(t *testing.T) {
	db := oldDatabase(t,
		`DROP TABLE rule_runs`,
		`CREATE TABLE rule_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, rule_id TEXT NOT NULL, user_id TEXT NOT NULL, occurrence_key TEXT NOT NULL,
			task_id TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, outcome TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', changes_json TEXT NOT NULL DEFAULT '[]', depth INTEGER NOT NULL DEFAULT 1)`,
		`INSERT INTO rule_runs (rule_id, user_id, occurrence_key, at, outcome) VALUES ('r', 'u', 'sched:2026-10-01T08:00', 1, 'applied'), ('r', 'u', 'evt:3:t', 2, 'applied'), ('r', 'u', 'overdue:t:2026-10-01', 3, 'failed')`)
	rows, err := db.Query(`SELECT run_id, source, run_as, steps_count, writes, failed_step, batches_json, undone_at IS NULL FROM rule_runs ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	want := []string{"r1 schedule", "r2 event", "r3 due"}
	i := 0
	for rows.Next() {
		var runID, source, runAs, batches string
		var steps, writes, failed int
		var notUndone bool
		if err := rows.Scan(&runID, &source, &runAs, &steps, &writes, &failed, &batches, &notUndone); err != nil {
			t.Fatal(err)
		}
		if got := runID + " " + source; got != want[i] || runAs != "u" || steps != 1 || writes != 0 || failed != -1 || batches != "[]" || !notUndone {
			t.Fatalf("row %d: %s %s %d %d %d %s %v", i, got, runAs, steps, writes, failed, batches, notUndone)
		}
		i++
	}
	if i != 3 {
		t.Fatalf("%d rows", i)
	}
}

// sso-email-verified D1: accounts whose provider identity carries the same
// address count as verified, the others do not.
func TestMigrationEmailVerified(t *testing.T) {
	db := oldDatabase(t,
		"ALTER TABLE users DROP COLUMN email_verified_at",
		"INSERT INTO users(id,email,password_hash,created_at) VALUES('u1','a@example.com','',5),('u2','b@example.com','x',6),('u3','c@example.com','x',7)",
		"INSERT INTO identities(id,user_id,issuer,subject,email,created_at) VALUES('i1','u1','https://sso','s1','a@example.com',1),('i3','u3','https://sso','s3','other@example.com',1)")
	var verified string
	if err := db.QueryRow("SELECT group_concat(id) FROM users WHERE email_verified_at IS NOT NULL").Scan(&verified); err != nil || verified != "u1" {
		t.Fatalf("verified = %q %v, want only u1", verified, err)
	}
}

// note-public-links D1: task pages stay task pages, and one active page per
// task and per note is enforced.
func TestMigrationNotePages(t *testing.T) {
	ctx := context.Background()
	db := oldDatabase(t,
		"DROP INDEX task_pages_note_active", "DROP INDEX task_pages_active",
		"ALTER TABLE task_pages DROP COLUMN note_id", "ALTER TABLE task_pages DROP COLUMN kind",
		"CREATE UNIQUE INDEX task_pages_active ON task_pages(task_id) WHERE revoked_at IS NULL",
		"INSERT INTO users(id,email,password_hash,created_at) VALUES('u1','a@example.com','h',1)",
		"INSERT INTO task_pages(id,task_id,user_id,secret_hash,rights,published_at) VALUES('old','t1','u1','h0','reply',1)")
	var kind string
	if err := db.QueryRowContext(ctx, "SELECT kind FROM task_pages WHERE id = 'old'").Scan(&kind); err != nil || kind != "task" {
		t.Fatalf("old page kind = %q %v", kind, err)
	}
	note := `INSERT INTO task_pages(id,task_id,user_id,secret_hash,rights,published_at,kind,note_id) VALUES(?,'','u1',?,'view',1,'note',?)`
	if _, err := db.ExecContext(ctx, note, "n1", "h1", "note1"); err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, note, "n2", "h2", "note2"); err != nil {
		t.Fatalf("a second note's page: %v", err)
	}
	if _, err := db.ExecContext(ctx, note, "n3", "h3", "note1"); err == nil {
		t.Fatal("a second active page for one note was accepted")
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO task_pages(id,task_id,user_id,secret_hash,rights,published_at) VALUES('p2','t1','u1','h4','view',1)`); err == nil {
		t.Fatal("a second active page for one task was accepted")
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO task_pages(id,task_id,user_id,secret_hash,rights,published_at,kind) VALUES('x','t9','u1','h5','view',1,'list')`); err == nil {
		t.Fatal("an unknown kind was accepted")
	}
}

// workspace-feature-switches D2: existing workspaces keep NULL (every feature on).
func TestMigrationWorkspaceFeatures(t *testing.T) {
	db := oldDatabase(t,
		"ALTER TABLE workspaces DROP COLUMN features",
		"INSERT INTO users(id,email,password_hash,created_at) VALUES('u1','a@example.com','h',1)",
		"INSERT INTO workspaces(id,kind,owner_id,name,created_at) VALUES('w1','created','u1','Family',1)")
	var features sql.NullString
	if err := db.QueryRow("SELECT features FROM workspaces WHERE id = 'w1'").Scan(&features); err != nil || features.Valid {
		t.Fatalf("features = %v %v, want NULL", features, err)
	}
}

// share-sub-projects D4: an invitation made before keeps NULL, the project alone.
func TestMigrationInvitationSubprojects(t *testing.T) {
	db := oldDatabase(t,
		"ALTER TABLE member_invitations DROP COLUMN subproject_ids",
		"INSERT INTO users(id,email,password_hash,created_at) VALUES('u1','a@example.com','h',1)",
		"INSERT INTO member_invitations(id,kind,target_id,inviter_id,email,role,created_at,expires_at) VALUES('i1','project','p1','u1','b@example.com','editor',1,2)")
	var subprojects sql.NullString
	if err := db.QueryRow("SELECT subproject_ids FROM member_invitations WHERE id = 'i1'").Scan(&subprojects); err != nil || subprojects.Valid {
		t.Fatalf("subprojects = %v %v, want NULL", subprojects, err)
	}
}
