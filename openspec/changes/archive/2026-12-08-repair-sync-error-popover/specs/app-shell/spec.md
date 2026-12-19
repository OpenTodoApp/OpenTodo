## MODIFIED Requirements

### Requirement: Sync status is quiet
The sidebar SHALL show the sync status only while it needs attention. While sync is healthy (synced, syncing, re-syncing after a restore, or uploading changes while online, however long they wait) nothing SHALL be shown for it; Settings → Data SHALL keep the state, the pending count, the last sync and whether live updates are connected, and the command palette's "Sync now" SHALL sync on demand. A state that needs attention SHALL take the brand line's place at the sidebar's end, in the same one-line slot, so nothing else in the sidebar moves when it appears or leaves. It SHALL be a warning while it recovers on its own (offline, a stale sync, or a demo's write budget used up, which the demo banner explains), shown with the hourglass icon in the warning tone, and an error while it needs the person (signed out, locked by encryption, two-factor set-up required, a server's limit, or a sync error such as a change the server refused), shown with the alert icon in the danger tone. Colour SHALL never be the only signal: in the expanded sidebar the words ("Offline · 2 pending", "Not synced since 14:05", "Signed out", "Locked", "Sync error") SHALL be visible beside the icon; on the icon rail the icon alone SHALL show, with the words in its tooltip; in the expanded sidebar the tooltip SHALL carry only a detail the words do not say, and none when there is no such detail; in both, the accessible name SHALL be the words followed by the detail (the server's sentence, what to do, or when it last synced). Activating the status SHALL open a popover with the full detail, Copy and Retry. The popover SHALL close when sync recovers. The two-factor set-up control SHALL open enrolment directly. The sync SHALL count as stale when it would otherwise be healthy (re-syncing after a restore included) but the last successful sync is more than 15 minutes old (or the page has been open for 15 minutes without one): it SHALL then read "Not synced since {time}" ("Not synced yet") as a warning, so changes that cannot sync for long are noticed online as well as offline. While a sync runs after a state that needs attention, the status SHALL keep that state's words, detail and severity, with the icon pulsing, until the sync settles, so retries do not switch between words and nothing.

#### Scenario: Synced
- **WHEN** the device is online, live and has no pending changes
- **THEN** no sync status is shown, the brand line is in its place, and Settings → Data reads "Up to date", the last sync time and "Live updates connected"

#### Scenario: An edit that uploads at once
- **WHEN** the device is online and the user renames a task, and the change reaches the server within a second
- **THEN** nothing is shown for the sync throughout

#### Scenario: Changes that keep waiting
- **WHEN** the device is online and a change is still pending 30 seconds after it was made, while syncs keep succeeding
- **THEN** nothing is shown for the sync; Settings → Data counts the change as waiting, and only a sync that stays without success for 15 minutes shows "Not synced since"

#### Scenario: Pending offline
- **WHEN** the device is offline with two unsynced changes
- **THEN** the sidebar's end reads "Offline · 2 pending" beside the hourglass in the warning tone at once, and its accessible name adds when it last synced

#### Scenario: Data stopped arriving
- **WHEN** the device is online and its last successful sync was an hour ago without an error
- **THEN** the sidebar's end reads "Not synced since" with that time as a warning, never nothing

#### Scenario: Needs the person
- **WHEN** the session ends, or an encrypted account's device is locked
- **THEN** the sidebar's end reads "Signed out" or "Locked" beside the alert icon in the danger tone, and its accessible name says what to do

#### Scenario: Icon rail
- **WHEN** the device goes offline while the sidebar is the icon rail
- **THEN** the hourglass alone takes the brand mark's place, and its tooltip and accessible name read "Offline" and when it last synced

#### Scenario: Nothing moves
- **WHEN** the status appears or leaves
- **THEN** the footer row's controls, the account name and the sidebar's scroller keep their size and place

#### Scenario: A failed sync retries
- **WHEN** the sidebar reads "Sync error" and the sync is tried again and fails again
- **THEN** "Sync error" and its detail stay throughout, the icon pulses while the retry runs, and the failure is announced once

#### Scenario: A retry that succeeds
- **WHEN** the sidebar reads "Offline · 2 pending" and the next sync uploads both changes
- **THEN** the words stay until the sync lands, and then the brand line returns
