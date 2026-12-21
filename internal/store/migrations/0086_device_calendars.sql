-- device-calendars (design D1): a calendar subscription whose occurrences a
-- device uploads instead of the server fetching a URL. A side table rather than
-- columns on calendar_subscriptions, because SQLite cannot run ALTER TABLE ADD
-- COLUMN idempotently (see 0047); a subscription with a row here is a device
-- subscription, never fetched. Server data: never synced, never written to the
-- op log, not in the export. Idempotent, safe to re-run.
CREATE TABLE IF NOT EXISTS calendar_device_sources (
  subscription_id    TEXT PRIMARY KEY REFERENCES calendar_subscriptions(id) ON DELETE CASCADE,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id          TEXT NOT NULL,           -- the device's calendar store id (D6)
  device_name        TEXT NOT NULL DEFAULT '',
  device_calendar_id TEXT NOT NULL,           -- the device's own id for the calendar
  busy_only          INTEGER NOT NULL DEFAULT 0,
  upload_hash        TEXT NOT NULL DEFAULT '',
  UNIQUE (user_id, device_id, device_calendar_id)
);
