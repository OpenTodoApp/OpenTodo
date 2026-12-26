-- event-linked-tasks (design D1): the UIDs of a calendar's events that repeat
-- (an RRULE or RDATE, or a RECURRENCE-ID override), so the link id of a
-- repeating occurrence names its occurrence and a single event's link stays
-- the same when it moves. A side table rather than a column on
-- calendar_events, because SQLite cannot run ALTER TABLE ADD COLUMN
-- idempotently (see 0047). Rewritten with the calendar's events.
--
-- Server-side cache: never synced, never written to the op log.
CREATE TABLE IF NOT EXISTS calendar_event_series (
  subscription_id TEXT NOT NULL REFERENCES calendar_subscriptions(id) ON DELETE CASCADE,
  uid             TEXT NOT NULL,
  PRIMARY KEY (subscription_id, uid)
);

-- Read every calendar again soon, in full, so the table is filled.
UPDATE calendar_subscriptions SET etag = '', last_modified = '', next_fetch_at = 0;
