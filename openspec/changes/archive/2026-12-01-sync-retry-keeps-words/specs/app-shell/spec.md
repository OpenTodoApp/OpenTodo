## MODIFIED Requirements

### Requirement: Sync status is quiet
Sync status SHALL be a dot in the sidebar footer, green when synced, animated while syncing, grey when offline and red on error, with the text ("Synced", "3 pending", "Offline") in its tooltip and announced to assistive technology. The text SHALL be visible beside the dot only while offline, on error, while changes are pending, or while the sync is stale. While the device is online (synced or syncing) and not stale, pending changes SHALL show their text beside the dot only once they have been pending for 5 seconds without a break; before that the dot alone SHALL show, with "{n} pending" in its tooltip and accessible name, so an edit that uploads within a few seconds does not flash words. The sync SHALL count as stale when the dot would otherwise read synced or syncing but the last successful sync is more than 15 minutes old (or the page has been open for 15 minutes without one): the dot SHALL then be amber and read "Not synced since {time}" ("Not synced yet"), and a click SHALL sync now. While a sync runs after offline, an error, a limit or another state that needs attention, the footer SHALL keep that state's text, detail and dot colour, with the dot animated, until the sync settles, so retries do not switch between words and the bare dot.

#### Scenario: Synced
- **WHEN** the device is online, live and has no pending changes
- **THEN** only the dot is shown, and hovering or focusing it reads "Synced · live updates connected"

#### Scenario: An edit that uploads at once
- **WHEN** the device is online and the user renames a task, and the change reaches the server within a second
- **THEN** only the pulsing dot is shown throughout, its accessible name reads "1 pending" until the upload lands, and no words appear beside it

#### Scenario: Changes that keep waiting
- **WHEN** the device is online and a change is still pending 5 seconds after it was made
- **THEN** the footer reads "1 pending" beside the dot until the change is on the server

#### Scenario: Pending offline
- **WHEN** the device is offline with two unsynced changes
- **THEN** the footer reads "Offline · 2 pending" beside the grey dot at once

#### Scenario: Data stopped arriving
- **WHEN** the device is online and its last successful sync was an hour ago without an error
- **THEN** the footer reads "Not synced since" with that time beside an amber dot, never "Synced"

#### Scenario: A failed sync retries
- **WHEN** the footer reads "Sync error" and the sync is tried again and fails again
- **THEN** "Sync error" and its detail stay beside the red dot throughout, the dot pulses while the retry runs, and the failure is announced once

#### Scenario: A retry that succeeds
- **WHEN** the footer reads "Offline · 2 pending" and the next sync uploads both changes
- **THEN** the words stay until the sync lands, and then only the dot is shown
