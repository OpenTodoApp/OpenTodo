-- routine-webhook-trigger (design D2): the address of a routine whose trigger
-- is `webhook`. Server state, never synced or exported: how a routine is
-- reached, not its definition. One address per routine; only the SHA-256 (hex)
-- of its secret is kept, the secret is shown once when it is made.
CREATE TABLE IF NOT EXISTS routine_hooks (
  rule_id      TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hash         TEXT NOT NULL UNIQUE,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER
) WITHOUT ROWID;
