-- What a registration with the push relay is waiting to be sent, and the relay
-- it was made with (OpenSpec change ios-push-relay, design D8). A side table
-- rather than columns on apple_devices, because SQLite cannot run ALTER TABLE
-- ADD COLUMN idempotently (see 0047). Written with the registration and gone
-- with it. Times of reminders and wakes only: no task, no reminder id.
CREATE TABLE IF NOT EXISTS apple_device_wakes (
  registration_id TEXT PRIMARY KEY REFERENCES apple_devices(id) ON DELETE CASCADE,
  relay_url       TEXT NOT NULL,              -- the relay that sealed the handle
  renew           INTEGER NOT NULL DEFAULT 0, -- 1: that relay no longer accepts the handle
  pending_due_at  INTEGER,                    -- Unix ms: the reminder time a due wake waits for
  due_after       INTEGER NOT NULL DEFAULT 0, -- Unix ms: the pause before a failed due wake is tried again
  due_held        INTEGER NOT NULL DEFAULT 0, -- Unix ms: the relay's Retry-After for due wakes
  refresh_held    INTEGER NOT NULL DEFAULT 0, -- Unix ms: the same for refresh wakes
  due_sent        TEXT NOT NULL DEFAULT '[]'  -- Unix ms of the due wakes of the last day
);
