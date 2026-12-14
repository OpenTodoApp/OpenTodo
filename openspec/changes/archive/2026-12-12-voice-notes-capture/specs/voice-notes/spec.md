## ADDED Requirements

### Requirement: Ways to start a recording
Where the browser can record, a voice note SHALL also start from the Stream composer (New voice note beside Save), from `r` on the Notes page, and from the installed web app's icon shortcut. Record in the `/` menu of a note the user can edit SHALL open the sheet titled Record; Done SHALL attach the recording to that note and insert it, followed by the words heard, at the selection in one change, without making a new note.

#### Scenario: Record inside a note
- **WHEN** the user writing a note types `/`, chooses Recording, speaks and presses Done
- **THEN** the recording and its words appear at the caret of that note and no new note is made

#### Scenario: Home screen shortcut
- **WHEN** the app opens with `?record=1`
- **THEN** the recording sheet opens and the parameter is removed from the address

### Requirement: Interrupted recordings
While recording, the device SHALL keep what was recorded so far on the device only, and SHALL clear it on Done and Discard. When the sheet opens and an earlier recording was not saved, it SHALL first offer it with its start time and length: Save it SHALL make a voice note of it, Discard it SHALL drop it, and a new recording SHALL start after either.

#### Scenario: Tab closed while recording
- **WHEN** the user records for two minutes, the tab closes, and later they open New voice note
- **THEN** the sheet offers the two-minute recording, and Save it makes a voice note of it
