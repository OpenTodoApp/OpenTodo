-- people-in-meetings (design D1): who is in a cached event, kept only while the
-- person whose calendar it is has People on. A series keeps its list once, under
-- the instance '', and an occurrence that differs has a row of its own.
--
-- Server-side cache: never synced, never written to the op log.
CREATE TABLE IF NOT EXISTS calendar_event_guests (
  subscription_id TEXT NOT NULL REFERENCES calendar_subscriptions(id) ON DELETE CASCADE,
  uid             TEXT NOT NULL,
  instance        TEXT NOT NULL,
  guests          TEXT NOT NULL, -- a JSON list of {name, email}
  PRIMARY KEY (subscription_id, uid, instance)
);

-- The calendars last read with their guests. One without a row is read in full
-- once, even when it has not changed.
CREATE TABLE IF NOT EXISTS calendar_guests_kept (
  subscription_id TEXT PRIMARY KEY REFERENCES calendar_subscriptions(id) ON DELETE CASCADE
);
