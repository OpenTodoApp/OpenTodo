# Design: feed-without-habits

## D1. Stored beside the feed token

The feed token is server data, not an op, so the switch is too: a side table `calendar_feed_without_habits(user_id)`, a row meaning "habits left out". A side table, not a column, because SQLite cannot run `ALTER TABLE ADD COLUMN` idempotently (migration 0047). Rotating the token replaces its row in `calendar_feed_tokens` and leaves this one, so the choice outlives a new address. Revoking keeps it too, so a new feed starts the way the last one ended.

## D2. Filtered when the feed is served

The feed is built from the same view as CalDAV (`davroutes.FeedTasks`). Each feed task carries `Habit` from the task's `habit` field, and the feed route drops those tasks while the switch is off. The `ETag` gains `-nohabits` while it is off, so a calendar app's conditional request picks up the change at once.

## D3. Where the switch is

The feed already has a row ("Feed URL" with Rotate and Revoke); the switch is the row under it, shown only while there is a feed, labelled "Include habits" with no description. It saves at once like every switch.

Data model: one new server table, no op change. Bundle: a few lines in the settings chunk, no dependency. Interface budget: one setting row in Settings, no list chrome, scroll region or shortcut.
