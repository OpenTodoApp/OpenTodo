## ADDED Requirements

### Requirement: The sync line in the native sidebar
With Native screens on, the native sidebar of an iPad or an Android tablet SHALL show the web sidebar's sync line, with its words, a shaped icon for its severity and its sentence for a screen reader, only while the sync needs attention. A tap on it SHALL ask the page to sync now. The words come from the web app; the shell decides nothing.

#### Scenario: Offline with changes waiting
- **WHEN** the person opens the sidebar on an iPad while offline with two changes not yet sent
- **THEN** its foot reads "Offline · 2 pending" beside an hourglass

#### Scenario: Back online
- **WHEN** the device syncs again
- **THEN** the line goes away

#### Scenario: A tap retries
- **WHEN** the person taps the line
- **THEN** the page syncs now, as the web footer's Retry
