-- workspace-calendars (design D1): the workspace a person shares a calendar
-- subscription with. No row: only they see it. Who may read it is asked from the
-- workspace's members at every read, so leaving needs no cleanup here. A side
-- table rather than a column, because SQLite cannot run ALTER TABLE ADD COLUMN
-- idempotently (see 0047).
--
-- Server-side state: never synced, never written to the op log.
CREATE TABLE IF NOT EXISTS calendar_subscription_workspaces (
  subscription_id TEXT PRIMARY KEY REFERENCES calendar_subscriptions(id) ON DELETE CASCADE,
  workspace_id    TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS calendar_subscription_workspaces_ws ON calendar_subscription_workspaces(workspace_id);
