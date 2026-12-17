# Tiered backup retention

## Why

GitHub issue #3131: scheduled backups have one retention rule (*keep last* N, optionally *delete older than* D days). A busy server that backs up hourly must keep 336 archives to hold two weeks of history, nearly all of them hourly copies nobody restores once they are a day old. Owners either accept up to a day of lost work or store hundreds of near-identical archives.

## What Changes

- Three keep rules beside *keep last*: *hourly*, *daily* and *weekly* (`retention.keepHourly`, `keepDaily`, `keepWeekly`, 0 = off, at most 1000). Each keeps the newest archive of each of the last N hours, days or ISO weeks that have an archive, in the server's time zone (as the schedule).
- An archive stays when any keep rule keeps it. *Delete older than* still removes anything older, and the newest archive and the one just written are never deleted, as today.
- Settings → Server → Backups: three number fields in the Retention group; the summary row lists the tiers that are on.
- Optional presets `OPENTODO_BACKUP_KEEP_HOURLY`, `_KEEP_DAILY`, `_KEEP_WEEKLY`, applied like the other `OPENTODO_BACKUP_*` presets (only while no backup settings are stored).

The hourly schedule already exists. All new fields default to 0, so existing servers keep exactly their current behaviour with no migration. No new mandatory environment variable, no op-log change, no new route.

## Out of scope

- Monthly or yearly tiers.
- Continuous replication (Litestream-style).
- Pruning archives other than OpenTodo's own (`opentodo-YYYYMMDD-HHMMSS-xxxxxxxx.tar[.gz][.enc]`).

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `backups`: retention gains hourly, daily and weekly keep rules.
