-- feed-without-habits: an account listed here keeps habits out of its task
-- feed (/feeds/<secret>/tasks.ics). No row: habits are in the feed. A side
-- table rather than a column on calendar_feed_tokens, because SQLite cannot
-- run ALTER TABLE ADD COLUMN idempotently (see 0047), and so rotating or
-- revoking the feed URL keeps the choice.
--
-- Server-side state: never synced, never written to the op log.
CREATE TABLE IF NOT EXISTS calendar_feed_without_habits (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
);
