-- A2A delegation (OpenSpec change `a2a-dispatch`, design D8, D2, D7): an agent
-- account's outbound connection to an A2A v1.0 agent, and the delegations queued
-- for it. Server-side account data like agent_accounts: never synced, never
-- written to the op log, not in the user export. Credentials are not stored
-- here; they live in <data>/secrets/a2a.json. Idempotent, safe to re-run.
CREATE TABLE IF NOT EXISTS a2a_connections (
  agent_user_id  TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  card_url       TEXT NOT NULL,
  endpoint_url   TEXT NOT NULL,
  credential_set INTEGER NOT NULL DEFAULT 0,
  enabled        INTEGER NOT NULL DEFAULT 1,
  last_ok_at     INTEGER,
  last_error     TEXT NOT NULL DEFAULT '',
  created_at     INTEGER NOT NULL
);

-- One row per assignment that is delegated. id is the A2A messageId sent on every
-- attempt (D7). task_id names an op-log entity, so it has no foreign key. While a
-- delegation is open (closed_at is null) a task has at most one per agent, so
-- reassigning to the same agent queues nothing new.
CREATE TABLE IF NOT EXISTS a2a_delegations (
  id             TEXT PRIMARY KEY,
  agent_user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id        TEXT NOT NULL,
  state          TEXT NOT NULL DEFAULT 'queued',
  a2a_task_id    TEXT NOT NULL DEFAULT '',
  a2a_context_id TEXT NOT NULL DEFAULT '',
  attempts       INTEGER NOT NULL DEFAULT 0,
  last_error     TEXT NOT NULL DEFAULT '',
  -- transitions counts the states written back as comments, so each comment id is unique.
  transitions    INTEGER NOT NULL DEFAULT 0,
  -- poll_failures and poll_wait_ms drive the poll backoff (spec "Open delegations are polled with backoff").
  poll_failures  INTEGER NOT NULL DEFAULT 0,
  poll_wait_ms   INTEGER NOT NULL DEFAULT 0,
  -- replied_through is the creation time of the newest human comment sent to the agent (spec "Human replies").
  replied_through INTEGER NOT NULL DEFAULT 0,
  next_due_at    INTEGER NOT NULL,
  opened_at      INTEGER NOT NULL,
  closed_at      INTEGER
);
CREATE INDEX IF NOT EXISTS a2a_delegations_due ON a2a_delegations(next_due_at);
CREATE INDEX IF NOT EXISTS a2a_delegations_agent ON a2a_delegations(agent_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS a2a_delegations_open ON a2a_delegations(agent_user_id, task_id) WHERE closed_at IS NULL;
