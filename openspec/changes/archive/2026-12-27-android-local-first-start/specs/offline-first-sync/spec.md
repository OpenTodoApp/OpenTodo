## MODIFIED Requirements

### Requirement: Local store is the source of truth
The client SHALL keep a complete copy of the user's projects and tasks in browser storage and SHALL render every view from that copy. Edits SHALL be applied to the local copy before any network activity. A visible Android app opening ordinary local content with a matching stored owner and no known enrolment restriction SHALL start from its local copy while the first status read is still pending, subject to the same encryption and unlock checks as offline. Otherwise, when a device that holds a signed-in account gets no answer to its first status read at start, it SHALL open its local copy after about two seconds. In both cases sync and relay SHALL wait for the server's answer or a failure, and the answer SHALL then apply as it would have on time (another account's session clears the copy, a signed-out session shows the sign-in screen). An unanswered request that fails counts as offline. If applying a received status fails, the client SHALL keep sync stopped and offer a retry. Edits made meanwhile are queued like offline edits, and convergence is unchanged.

#### Scenario: Edit with no network
- **WHEN** the device is offline and the user creates, edits, completes or deletes tasks
- **THEN** every change is visible immediately and survives a page reload

#### Scenario: App loads offline
- **WHEN** the installed app is opened with no network after at least one successful sign-in
- **THEN** it opens to the user's tasks without an error page

#### Scenario: Server does not answer at start
- **WHEN** a browser is opened on a device that holds a signed-in account and the server does not answer the status read
- **THEN** the device's copy opens after about two seconds, and sync starts only once the server answers or the request fails

#### Scenario: Returning to Android on a slow connection
- **WHEN** the visible Android app recognizes the local owner and the server has yet to answer
- **THEN** local content opens as soon as the local checks finish and no sync or relay starts while waiting

#### Scenario: Status supersedes the local account
- **WHEN** the status returns during or after the local read with a different account, a restricted session or a sign-out
- **THEN** the normal account change, enrolment or sign-in flow wins and a late local read cannot restore the old session

#### Scenario: Local data is protected
- **WHEN** the Android shell opens with a missing or mismatched owner, a known enrolment restriction or an encrypted account without its key
- **THEN** the early start cannot reveal the local tasks

#### Scenario: Applying a different account fails
- **WHEN** a different account answers and the device cannot clear the previous account
- **THEN** the previous copy closes and neither sync nor relay starts

#### Scenario: An account changes while the previous answer is being applied
- **WHEN** another status check begins while a previous answer is preparing the local account
- **THEN** the earlier answer cannot reopen a signed-out session or start sync, and a failed recheck cannot confirm the previous account
