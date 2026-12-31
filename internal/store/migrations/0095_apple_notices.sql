-- Notices other than reminders for the iPhone app (OpenSpec change
-- iphone-notices): the kinds a registration chose, the notice wake it waits to
-- be sent, and the notices its notification extension has not fetched yet.
-- Side tables of apple_devices, gone with the registration (see 0093 for why
-- not columns). The relay never sees any of it: it is told only "a notice".
CREATE TABLE IF NOT EXISTS apple_device_notices (
  registration_id   TEXT PRIMARY KEY REFERENCES apple_devices(id) ON DELETE CASCADE,
  notify            TEXT NOT NULL DEFAULT '{"reminder":true}', -- the kinds, as a Web Push subscription's
  pending_notice_at INTEGER,                    -- Unix ms: a notice wake waits from then
  notice_after      INTEGER NOT NULL DEFAULT 0, -- Unix ms: the pause before a failed one is tried again
  notice_held       INTEGER NOT NULL DEFAULT 0, -- Unix ms: the relay's Retry-After, or an old relay
  notice_sent       TEXT NOT NULL DEFAULT '[]'  -- Unix ms of the notice wakes of the last day
);

-- What happened, kept for the extension to fetch with the device's due token:
-- the same payload a browser would get, titles included only to be left out
-- again when the device or the account does not allow them. At most a day.
CREATE TABLE IF NOT EXISTS apple_notices (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id TEXT NOT NULL REFERENCES apple_devices(id) ON DELETE CASCADE,
  payload         TEXT NOT NULL,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS apple_notices_registration ON apple_notices (registration_id, id);
