## ADDED Requirements

### Requirement: Steps on a habit
A task SHALL have the additive field `habit_steps`: an ordered list of at most 20 steps, each with an id unique in the list and a text of 1 to 140 characters on one line, `[]` by default. It SHALL be one whole value that converges by last-writer-wins, user-written content (encrypted as one value on an end-to-end encrypted account) and editable offline. A habit with at least one step SHALL be a multi-step habit. The habit form SHALL offer **Steps** in its Add menu; once added, each step SHALL be a line that can be renamed, removed and reordered by drag or with Alt+Up and Alt+Down on its handle, all saved in the form's one batch with one Undo. A habit SHALL have steps or an amount, not both: the form SHALL offer one or the other, and a habit that holds both after concurrent edits SHALL read as an amount habit, its steps neither shown nor counted. A client that does not know the field SHALL show the habit as a habit without steps.

#### Scenario: Create the dishwasher habit
- **WHEN** the user creates "Take care of the dishwasher" with the steps "Unload plates and dishes", "Unload cutlery", "Clean the filter" and "Load dirty dishes"
- **THEN** the habit's page lists the four steps in that order, all open, and its day mark reads "0 of 4"

#### Scenario: Reorder offline
- **WHEN** the device is offline and the user moves "Clean the filter" to the top and saves
- **THEN** the new order shows at once on that device and reaches the other devices on the next sync

#### Scenario: Two devices edit the steps
- **WHEN** device A adds a step and device B renames a step of the same habit, both offline, and both sync
- **THEN** every device ends with the list written with the greater timestamp

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption saves a habit's steps
- **THEN** the server holds one ciphertext value for the list, and the habit's numbers on the server are unchanged

#### Scenario: Too many steps
- **WHEN** a client writes a list of 21 steps, or a step with an empty text
- **THEN** the op is refused and nothing changes

### Requirement: Checking a step
Checking or unchecking a step SHALL write the step's mark for that day: a `habit_tally` row with the additive field `step` set to the step id, `device` empty, `count` 1 when checked and 0 when unchecked, and a name-based id derived from the series, the day and the step, so that every device writes the same row and converges by last-writer-wins on its count. Its series, day and step SHALL never change. Marks SHALL follow the tally's sharing, export, trash and encryption rules (the step id and count are not content). The day's amount of an amount habit SHALL sum only tallies without a step. Every day SHALL start with every step open; no reset is written. Checking the last open step of the current steps SHALL check the day in, in the same batch, exactly as a check-in does, with one Undo for both. Unchecking a step of a done day SHALL take the check-in back and, in the same batch, mark the other current steps checked. Steps MAY be checked in any order. All of it SHALL work offline.

#### Scenario: One step at a time
- **WHEN** the user checks "Unload cutlery" on today's dishwasher habit
- **THEN** that step is checked, the day mark is filled by one quarter and reads "1 of 4", and the habit is still due today

#### Scenario: The last step checks the day in
- **WHEN** three steps are checked and the user checks the fourth
- **THEN** today is done, the series moves on as with any check-in, and one Undo unchecks the step and takes the check-in back

#### Scenario: Taking a step back on a done day
- **WHEN** today is done and the user unchecks "Clean the filter"
- **THEN** the check-in is taken back, the other three steps stay checked, and the day reads "3 of 4"

#### Scenario: Two phones, offline
- **WHEN** phone A checks "Unload plates and dishes" and phone B checks "Unload cutlery", both offline, and both sync
- **THEN** every device reads "2 of 4" for today

#### Scenario: Check and uncheck on two devices
- **WHEN** phone A checks "Unload cutlery" and later phone B unchecks it, both offline, and both sync
- **THEN** every device ends with the value written with the greater timestamp

#### Scenario: A new day
- **WHEN** yesterday all four steps were checked and today begins
- **THEN** today's four steps are open and yesterday stays done

#### Scenario: A whole check-in
- **WHEN** the user checks the habit in with Check in, `Space` or a script, without checking steps
- **THEN** the day is done and every step reads checked

### Requirement: Partial days from steps
A day of a multi-step habit SHALL read from its occurrence record as before when it has one; a done day SHALL read as every step checked. A day with no record and at least one mark with count 1 SHALL be **partial**: it SHALL count as tiny for kept, strength, streaks and a target's period, as a partial amount day does, on the devices and on the server alike, pinned by the shared vectors. A mark SHALL count whether or not its step is still in the list, so the server needs no content. The day's share on screen SHALL be the current steps with a live mark over the number of current steps, full for a done day. Changing the steps SHALL never rewrite a day that has a record; a step added before today is done SHALL be needed for today.

#### Scenario: Partial keeps the streak
- **WHEN** an `every day` dishwasher habit was done on the 11th and 12th, had two of four steps checked on the 13th, and is due on the 14th
- **THEN** the 13th reads as partial, counts as tiny, and the streak is 3

#### Scenario: Same numbers on the server
- **WHEN** the shared vectors with step marks are run by the Go and the TypeScript code
- **THEN** every vector gives the same states and numbers on both sides

#### Scenario: Step added mid-day
- **WHEN** today has all four steps checked except the last and the user adds a fifth step
- **THEN** today reads "3 of 5"; a day done before the edit stays done

### Requirement: Steps on screen
The day mark of a multi-step habit (Today's card, the Habits screen's week board, the phone's rows and rings) SHALL be filled by the day's share, as an amount habit's, and its measure SHALL read "N of M". Pressing it SHALL check the next open step in list order and be named for it ("Check off Unload cutlery"); on a done day it SHALL be a pressed toggle that takes the check-in back. The habit's page SHALL list today's steps as checkboxes, checkable in any order with the keyboard and by touch, and a past day chosen in the month SHALL show its marks without editing them. No row, chip, setting or shortcut SHALL be added to task lists or the page chrome.

#### Scenario: Ring in Today
- **WHEN** the dishwasher habit has one of four steps checked and the user presses its ring in Today
- **THEN** "Unload cutlery", the next open step, is checked, the card reads "2 of 4", and a screen reader announced the ring as "Check off Unload cutlery"

#### Scenario: Narrow screen
- **WHEN** the habit page of the dishwasher habit is opened on a 390 px phone
- **THEN** today's four steps show as a checklist under Check in, each checkable with one tap

### Requirement: Steps in tools, routes and the CLI
`list_habits`, `get_habit`, `GET /api/v1/habits` and `GET /api/v1/habits/{id}` SHALL carry `steps` (each id with its text as untrusted text; `null` with `encrypted: true` when the server holds ciphertext) and, per day, `steps_done` (the step ids with a live mark). `log_habit` and `POST /api/v1/habits/{id}/log` SHALL accept `step` (a step id, or its text matched without regard to case) with `state` `done` (the default) or `clear`, write the mark and, when it completes or breaks a done day, the check-in as the app does, through the op log, and answer the updated habit. They SHALL answer 400 `invalid_input` naming `step` for a habit without steps, a step the habit does not have, or `step` given with `amount`; and 409 `encryption_enabled` for `step` on an end-to-end encrypted account, where `state` alone keeps working. The route SHALL keep its authentication: 401 without credentials, 403 `insufficient_scope` for a `read` token, 404 `not_found` for a habit the user cannot see. `create_tasks` and `update_tasks` SHALL accept `habit_steps` as a list of texts or of `{id, text}`, at most 20. `ot habits log <habit> --step <text|id> [--clear]` SHALL log one step through the route.

#### Scenario: A shortcut checks one step
- **WHEN** a shortcut posts `{"step": "unload cutlery"}` to the dishwasher habit's log route with a `full` token
- **THEN** that step is checked for today and the answer carries `steps_done` with its id

#### Scenario: Not signed in
- **WHEN** the log route is called with a step and no credentials
- **THEN** it answers 401 and nothing is written

#### Scenario: Read token
- **WHEN** a `read` token posts a step to the log route
- **THEN** it answers 403 `insufficient_scope` and nothing is written

#### Scenario: Unknown step
- **WHEN** a client posts `{"step": "Polish the glasses"}` to the dishwasher habit
- **THEN** it answers 400 `invalid_input` naming `step`, and nothing is written

#### Scenario: Encrypted account
- **WHEN** a script posts `{"step": "Unload cutlery"}` for a habit of an end-to-end encrypted account
- **THEN** it answers 409 `encryption_enabled` and nothing is written, and posting `{"state": "done"}` checks the day in

### Requirement: Steps and reminders
A multi-step habit's reminders SHALL be those of any habit (Remind me at and its later times). **Done** on one of its reminders SHALL check the whole day in, so every step reads checked.

#### Scenario: Done from the notification
- **WHEN** the dishwasher habit reminds at 19:00 and the user chooses Done on the notification
- **THEN** today is done and the habit's page shows every step checked
