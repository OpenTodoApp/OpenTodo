## MODIFIED Requirements

### Requirement: Local store is the source of truth
The client SHALL keep a complete copy of the user's projects and tasks in browser storage and SHALL render every view from that copy. Edits SHALL be applied to the local copy before any network activity. When a device that holds a signed-in account gets no answer to its first status read at start, it SHALL open its local copy after about two seconds; sync SHALL wait for the server's answer or a failure, and the answer SHALL then apply as it would have on time (another account's session clears the copy, a signed-out session shows the sign-in screen). A failure counts as offline, as before. Edits made meanwhile are queued like offline edits, and convergence is unchanged.

#### Scenario: Edit with no network
- **WHEN** the device is offline and the user creates, edits, completes or deletes tasks
- **THEN** every change is visible immediately and survives a page reload

#### Scenario: App loads offline
- **WHEN** the installed app is opened with no network after at least one successful sign-in
- **THEN** it opens to the user's tasks without an error page

#### Scenario: Server does not answer at start
- **WHEN** the app is opened on a device that holds a signed-in account and the server does not answer the status read
- **THEN** the device's copy opens after about two seconds, and sync starts only once the server answers or the request fails
