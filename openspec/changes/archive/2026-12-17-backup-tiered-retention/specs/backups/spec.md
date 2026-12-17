## MODIFIED Requirements

### Requirement: Schedule and retention
The owner SHALL be able to enable a schedule (hourly, daily or weekly at a chosen time, evaluated in the server's time zone) and a retention policy (keep the last N backups, N at least 1 and default 7; optionally keep the newest backup of each of the last H hours, D days and W ISO weeks that have a backup, each 0 = off by default and at most 1000, in the server's time zone; and optionally delete backups older than A days). A backup SHALL be kept when any keep rule keeps it, and the age limit SHALL still delete older backups. Retention SHALL be applied at the destination after a successful run and SHALL never delete the backup just written or the newest backup. With every hourly, daily and weekly rule off, retention SHALL behave exactly as keep-last plus the age limit. Retention runs on the server only: devices, offline or not, and the op log are unaffected, and the settings change only through the owner's settings while the server is reachable. A missed run (server stopped) SHALL execute once at startup when the schedule was due.

#### Scenario: Retention after a run
- **WHEN** the policy keeps 7 backups, 7 exist and a new one succeeds
- **THEN** the oldest is deleted and the newest remains

#### Scenario: Hourly and daily tiers
- **WHEN** hourly backups have run for three days and the policy keeps the last 1, 24 hourly and 3 daily
- **THEN** the backups of the last 24 hours and the newest backup of each of the two days before remain, and the rest are deleted

#### Scenario: Days that have a backup
- **WHEN** the policy keeps 3 daily and backups exist only on the 1st, 5th, 9th and 10th of the month
- **THEN** the newest backups of the 10th, 9th and 5th remain and the backup of the 1st is deleted

#### Scenario: Age limit over the tiers
- **WHEN** the policy keeps 10 daily and deletes backups older than 14 days
- **THEN** a daily backup older than 14 days is deleted, unless it is the newest backup

#### Scenario: Invalid tier
- **WHEN** the owner submits a negative hourly, daily or weekly count, or one above 1000
- **THEN** the settings are refused with an error naming the field and the previous settings stay active

#### Scenario: Missed schedule
- **WHEN** a daily backup was due while the server was stopped and the server starts again
- **THEN** a backup runs shortly after startup and the schedule continues from the configured time
