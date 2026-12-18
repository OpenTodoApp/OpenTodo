# Design: tiered backup retention

## Decisions

**D1. Buckets that hold an archive, as restic and Borg count them.** *Keep daily* 14 keeps the newest archive of each of the 14 most recent days that have one, not of the 14 calendar days before now. A server that was stopped for a week still keeps 14 daily archives instead of a handful. Archives are walked newest first; an archive is kept when its bucket differs from the previous kept bucket and fewer than N buckets were kept.

**D2. Buckets in the server's time zone.** Hours and days are those of the zone the schedule uses (`Service.loc`, the process `TZ`), so "daily" matches the owner's day. Weeks are ISO weeks (Monday to Sunday) of that zone. The time comes from the archive name, which is UTC.

**D3. Union of keep rules; the age limit stays a ceiling.** An archive is kept when *keep last* or any tier keeps it. *Delete older than* already removes archives within *keep last* today, so it keeps that meaning over the tiers: an owner who sets an age limit gets no archive older than it (except the newest). With every tier at 0, the kept set is exactly the newest *keep last*, so the behaviour of existing servers is unchanged.

**D4. Safety rules unchanged.** The newest archive and the archive just written are never deleted, a listing that lags behind the write still counts the new archive, and only names matching the archive pattern are considered.

**D5. Settings shape.** Three integers on the existing `retention` object (0 to 1000, 0 = off). Stored settings without them decode as 0. The client and server ship together, so the web type has them as required numbers.

## Data model

Additive: three fields on the stored backup settings JSON. No op, no table, no route change.

## Interface

Three number fields (Hourly, Daily, Weekly; 0 = off) after *Keep the last* in the existing Retention group of the backup settings dialog, which already wraps; the summary row adds "24 hourly · 14 daily" only for tiers that are on. No new screen, row of chrome, shortcut or scroll region.

## Dependencies

None. No effect on image size or memory.
