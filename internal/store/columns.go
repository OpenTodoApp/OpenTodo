package store

import (
	"context"
	"database/sql"
	"fmt"
)

// column is a column a Go step adds to an existing table. ALTER TABLE ADD
// COLUMN cannot be repeated (see 0037), so these are not numbered files: each
// open adds the ones missing. then runs in the same transaction when the column
// is added: the backfill of rows written before it.
type column struct {
	table, name, def string
	then             []string
}

// lateColumns are added in this order after the numbered migrations. Server
// state, never synced or exported. Released migration files still name the
// step functions these entries replaced (store.migrateNotePages and the like).
var lateColumns = []column{
	// The membership a workspace grants (0045_workspaces).
	{table: "project_members", name: "via", def: "TEXT NOT NULL DEFAULT ''"},
	// Picture provenance (oidc-profile-pictures).
	{table: "user_profiles", name: "avatar_source", def: "TEXT"},
	{table: "user_profiles", name: "avatar_provider_url", def: "TEXT"},

	// What a routine run records (routines-engine D10). Rows written before
	// read: run_id from their row id, run_as as the rule's user, source from
	// their occurrence key, one step and no writes counted.
	{table: "rule_runs", name: "run_id", def: "TEXT NOT NULL DEFAULT ''"},
	{table: "rule_runs", name: "source", def: "TEXT NOT NULL DEFAULT 'event'"},
	{table: "rule_runs", name: "run_as", def: "TEXT NOT NULL DEFAULT ''"},
	{table: "rule_runs", name: "test", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "rule_runs", name: "steps_count", def: "INTEGER NOT NULL DEFAULT 1"},
	{table: "rule_runs", name: "writes", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "rule_runs", name: "duration_ms", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "rule_runs", name: "undone_at", def: "INTEGER"},
	// The server timestamp of the undo's ops: the history labels that batch
	// "Routine (<name>) undone".
	{table: "rule_runs", name: "undo_ts", def: "INTEGER"},
	// What the run wrote, for Undo: [{"e": entity, "id": id, "f": [fields], "c": created}].
	{table: "rule_runs", name: "batches_json", def: "TEXT NOT NULL DEFAULT '[]'"},
	{table: "rule_runs", name: "failed_step", def: "INTEGER NOT NULL DEFAULT -1", then: []string{
		`UPDATE rule_runs SET run_id = 'r' || id WHERE run_id = ''`,
		`UPDATE rule_runs SET run_as = user_id WHERE run_as = ''`,
		`UPDATE rule_runs SET source = CASE
			WHEN occurrence_key LIKE 'sched:%' THEN 'schedule'
			WHEN occurrence_key LIKE 'due:%' OR occurrence_key LIKE 'overdue:%' THEN 'due'
			ELSE 'event' END`,
		`CREATE UNIQUE INDEX IF NOT EXISTS rule_runs_run_id ON rule_runs (run_id)`,
		`CREATE INDEX IF NOT EXISTS rule_runs_user_at ON rule_runs (user_id, at)`,
	}},
	// The Inbox card (routines-editor D10, D12): dismissed_at, a success line
	// dismissed on any device; seen_at, when the server first found the user's
	// seen marker past a failed run (retention keeps it 30 days after that).
	{table: "rule_runs", name: "dismissed_at", def: "INTEGER"},
	{table: "rule_runs", name: "seen_at", def: "INTEGER"},

	// routines-ai-step (0053_routines_ai.sql has its new tables). The
	// automatic fallback to proposals (D5): why and when (server time,
	// compared with the winning op of rule.ai_apply), and the failed runs in a row.
	{table: "rule_state", name: "ai_fallback_reason", def: "TEXT NOT NULL DEFAULT ''"},
	{table: "rule_state", name: "ai_fallback_at", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "rule_state", name: "ai_failures", def: "INTEGER NOT NULL DEFAULT 0"},
	// A run's AI tokens (counts only) and whether it applied an AI result
	// without asking (the Inbox card always lists those, D4).
	{table: "rule_runs", name: "tokens", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "rule_runs", name: "ai_auto", def: "INTEGER NOT NULL DEFAULT 0"},
	// A device run (D7, D9): the device it was sent to, and when.
	{table: "rule_runs", name: "device_id", def: "TEXT NOT NULL DEFAULT ''"},
	{table: "rule_runs", name: "dispatched_at", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "rule_step_runs", name: "tokens", def: "INTEGER NOT NULL DEFAULT 0"},
	// "Run my routines on this device" and what the device announced (D7).
	{table: "relay_devices", name: "routines", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "relay_devices", name: "capabilities", def: "TEXT NOT NULL DEFAULT ''"},
	// A row is an MCP relay opt-in, a routines opt-in or both: the MCP one
	// ends when the device locks, the routines one survives it (D7). Rows
	// made before this column were MCP opt-ins.
	{table: "relay_devices", name: "mcp", def: "INTEGER NOT NULL DEFAULT 1"},
	// The session a device run is bound to and the routine's revision when it
	// was sent (D8: only that device commits; a changed routine is refused).
	{table: "rule_runs", name: "device_session", def: "TEXT NOT NULL DEFAULT ''"},
	{table: "rule_runs", name: "device_rev", def: "TEXT NOT NULL DEFAULT ''"},
	// The disclosure version the person accepted for routines (D10); 0 = none.
	{table: "assistant_consent", name: "routines_version", def: "INTEGER NOT NULL DEFAULT 0"},
	// The blocks a run's Ask AI steps showed (assistant-routine-blocks D1): a
	// JSON list of kinds and checked parameters (ids, days), never text; '' is none.
	{table: "rule_runs", name: "blocks_json", def: "TEXT NOT NULL DEFAULT ''"},

	// routines-shared. The run-as person of a shared routine (D4): the author
	// of the winning enabled: true, and when the server saw it; paused_by names
	// the member whose edit paused it (D5).
	{table: "rule_state", name: "run_as", def: "TEXT NOT NULL DEFAULT ''"},
	{table: "rule_state", name: "run_as_since", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "rule_state", name: "paused_by", def: "TEXT NOT NULL DEFAULT ''"},
	// An event for a project's routines only (D3): any member's batch fires
	// them, never the run-as person's personal rules.
	{table: "rule_events", name: "for_project", def: "TEXT NOT NULL DEFAULT ''"},
	// A shared routine's runs carry its project, so every member sees them (D7).
	{table: "rule_runs", name: "project_id", def: "TEXT NOT NULL DEFAULT ''", then: []string{
		`CREATE INDEX IF NOT EXISTS rule_runs_project ON rule_runs (project_id, id) WHERE project_id != ''`,
	}},

	// The disclosure version whose notice the person dismissed, 0 = none
	// (assistant-disclosure-notice D1).
	{table: "assistant_consent", name: "seen_version", def: "INTEGER NOT NULL DEFAULT 0"},
	// Input read from and written to the provider's prompt cache, apart from
	// fresh input_tokens (assistant-usage-cache D2). Rows recorded before hold
	// 0 (their cached input is in input_tokens), so their totals don't change.
	{table: "assistant_usage", name: "cached_read", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "assistant_usage", name: "cached_write", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "assistant_usage_own_key", name: "cached_read", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "assistant_usage_own_key", name: "cached_write", def: "INTEGER NOT NULL DEFAULT 0"},
	// A device's choices of assignment and status pushes (assignee-notifications
	// D2), off until the user turns them on. Device state like include_content.
	{table: "push_subscriptions", name: "notify_assigned", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "push_subscriptions", name: "notify_status", def: "INTEGER NOT NULL DEFAULT 0"},
	// The other push categories (push-categories D2): reminders on, as every
	// device received them before categories, the rest off until turned on.
	{table: "push_subscriptions", name: "notify_reminder", def: "INTEGER NOT NULL DEFAULT 1"},
	{table: "push_subscriptions", name: "notify_mentioned", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "push_subscriptions", name: "notify_unblocked", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "push_subscriptions", name: "notify_page", def: "INTEGER NOT NULL DEFAULT 0"},
	{table: "push_subscriptions", name: "notify_routine", def: "INTEGER NOT NULL DEFAULT 0"},
	// Each event's link in the audit log's hash chain (audit-hash-chain,
	// migration 0060). Events from before keep a NULL hash, outside the chain.
	{table: "audit_events", name: "hash", def: "TEXT"},
	// When the account's address was last shown to belong to its holder
	// (sso-email-verified D1): a confirmed email change or sign-up, or a
	// provider identity with a verified address. Single sign-on links to an
	// existing account by email only while it is set. Accounts whose provider
	// identity carries the same address count as verified; the others link
	// from Settings while signed in.
	{table: "users", name: "email_verified_at", def: "INTEGER", then: []string{
		`UPDATE users SET email_verified_at = created_at
		WHERE id IN (SELECT user_id FROM identities WHERE identities.email = users.email)`,
	}},
	// 1 for an account that single sign-on created from an address its
	// provider never marked as verified, under the owner's switch
	// (sso-missing-email-verified). While its address is not confirmed, adding
	// it to a project or workspace treats it as unknown.
	{table: "users", name: "email_assumed", def: "INTEGER NOT NULL DEFAULT 0"},
	// Note pages (note-public-links D1, migration 0073): pages written before
	// are task pages, and one page is active per task and per note.
	{table: "task_pages", name: "kind", def: "TEXT NOT NULL DEFAULT 'task' CHECK (kind IN ('task','note'))"},
	{table: "task_pages", name: "note_id", def: "TEXT", then: []string{
		`DROP INDEX IF EXISTS task_pages_active`,
		`CREATE UNIQUE INDEX IF NOT EXISTS task_pages_active ON task_pages(task_id) WHERE revoked_at IS NULL AND kind = 'task'`,
		`CREATE UNIQUE INDEX IF NOT EXISTS task_pages_note_active ON task_pages(note_id) WHERE revoked_at IS NULL AND kind = 'note'`,
	}},
	// The workspace's feature switches as a JSON object (workspace-feature-
	// switches D2, migration 0075). NULL reads as every feature on.
	{table: "workspaces", name: "features", def: "TEXT"},
	// The sub-projects accepting a project invitation also adds the person to:
	// a JSON array of project ids, listed when it was made (share-sub-projects
	// D4). NULL, as on invitations made before, is the project alone.
	{table: "member_invitations", name: "subproject_ids", def: "TEXT"},
	// A note page that shows the note's passage comments, chosen when it is
	// published (note-pages-comments D1). Off on pages made before.
	{table: "task_pages", name: "include_comments", def: "INTEGER NOT NULL DEFAULT 0"},
	// The fields a task.changed event names (task-changed-trigger D3),
	// comma-separated; empty for every other kind.
	{table: "rule_events", name: "fields", def: "TEXT NOT NULL DEFAULT ''"},
	// Whether the user lets AI apps see their people (people D8), beside
	// allow_writes. Off until they say so.
	{table: "user_agent_access", name: "allow_people", def: "INTEGER NOT NULL DEFAULT 0"},
	// What the user tells every AI app that connects (mcp-custom-instructions
	// D2), as written: the server sends it, so it is never encrypted.
	{table: "user_agent_access", name: "instructions", def: "TEXT NOT NULL DEFAULT ''"},
	// The hash of the refresh token a device was given for a used one
	// (device-lost-answer D2). Empty, as on rows from before, is one that is
	// never answered again.
	{table: "device_sign_in_refresh_used", name: "successor", def: "TEXT NOT NULL DEFAULT ''"},
}

// addColumns adds each column its table lacks, with its backfill. A table not
// created yet is left alone. One query per column when there is nothing to do.
func addColumns(ctx context.Context, db *sql.DB, cols []column) error {
	for _, c := range cols {
		var n, has int
		if err := db.QueryRowContext(ctx, `SELECT COUNT(*), COALESCE(SUM(name = ?), 0) FROM pragma_table_info(?)`, c.name, c.table).Scan(&n, &has); err != nil {
			return err
		}
		if n == 0 || has > 0 {
			continue
		}
		if err := execTx(ctx, db, append([]string{`ALTER TABLE ` + c.table + ` ADD COLUMN ` + c.name + ` ` + c.def}, c.then...)); err != nil {
			return fmt.Errorf("add %s.%s: %w", c.table, c.name, err)
		}
	}
	return nil
}

// execTx runs queries in one transaction.
func execTx(ctx context.Context, db *sql.DB, queries []string) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	for _, q := range queries {
		if _, err := tx.ExecContext(ctx, q); err != nil {
			return err
		}
	}
	return tx.Commit()
}
