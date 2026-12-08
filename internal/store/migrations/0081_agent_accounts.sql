-- Agent accounts (OpenSpec change `agent-accounts`, design D1): a side table
-- marking non-interactive agent accounts in `users` and recording their human
-- owner. Server-side account state like user_status: never synced, never
-- written to the op log, not in the user export. Idempotent, so the migration
-- is safe to re-run.
CREATE TABLE IF NOT EXISTS agent_accounts (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  owner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_accounts_owner ON agent_accounts(owner_id);
