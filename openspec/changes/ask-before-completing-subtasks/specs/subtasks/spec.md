## MODIFIED Requirements

### Requirement: Completing a parent
Completing a parent SHALL also complete every open descendant, one completion operation per task, so the result converges on every device, unless the account chose to keep open subtasks or the person answered so when asked ("Asking before completing open subtasks"): the synced preference `user_prefs.complete_subtasks` is empty by default (complete them), `keep` completes only the parent and `ask` asks; an unknown value reads as empty. Settings → General → Tasks SHALL offer the choice as one control, "Complete subtasks with parent", with the options "Complete them" (the default), "Keep them open" and "Ask each time" and no helper text; the client SHALL NOT ask unless the preference is `ask`. A completion that does not ask ("Completions that do not ask") SHALL treat `ask` as empty. The choice SHALL apply on every device after sync and offline as soon as it is made, and converge last-writer-wins. A bulk completion SHALL follow the same choice, and so SHALL every other completion the account makes: Close the day, a repeating task whose series ends, automation rules and routines, the agent tools (MCP, the REST agent routes and the in-app assistant on the device), `ot done` (whose `--subtasks=false` completes only the task), and a public link or task page (with its owner's choice). The REST collection route `PATCH /api/v1/tasks/{id}` SHALL keep completing only the task it names (API 1.x). Undo of a completion SHALL reopen every task that completion wrote. Reopening a parent SHALL reopen only the parent. Completing the last open subtask SHALL not complete the parent automatically but SHALL offer a one-key action to complete it. Under concurrent edits, a subtask added to a parent that was completed on another device SHALL remain open and SHALL be kept ("Kept subtasks").

#### Scenario: Complete the parent
- **WHEN** the user completes "Plan trip" while two of its subtasks are open, with the default choice
- **THEN** "Plan trip" and both subtasks gain a completion time and appear in Completed

#### Scenario: Keep open subtasks
- **WHEN** the user has chosen "Keep them open" and completes "Plan trip" while "Book hotel" is open
- **THEN** only "Plan trip" gains a completion time, and "Book hotel" stays open and is kept

#### Scenario: Undo either way
- **WHEN** the user completes "Plan trip" with any choice or answer and activates Undo
- **THEN** "Plan trip" and every subtask the completion completed are open again, and nothing is kept

#### Scenario: An assistant completes a parent
- **WHEN** an AI assistant completes "Plan trip" through MCP while "Book hotel" is open, with the default choice
- **THEN** both are completed in one batch; with "Keep them open", only "Plan trip" is, and "Book hotel" is kept

#### Scenario: Choice offline
- **WHEN** the device is offline and the user chooses "Keep them open"
- **THEN** the next completion on this device keeps open subtasks at once, and the other devices follow after sync

#### Scenario: Last subtask completed
- **WHEN** the user completes the only remaining open subtask of "Plan trip"
- **THEN** "Plan trip" stays open showing "5/5" and a prompt offers to complete it with Enter

#### Scenario: Concurrent complete and add
- **WHEN** device A completes "Plan trip" offline while device B adds subtask "Insurance" under it offline, and both sync
- **THEN** "Plan trip" is completed, "Insurance" is open and kept, and listed in the Subtasks of "Plan trip", on both devices

## ADDED Requirements

### Requirement: Asking before completing open subtasks
With `user_prefs.complete_subtasks` set to `ask`, a person who completes one task or several by hand in the web app, on any screen and at any width, SHALL be asked before anything is written, whenever that completion would also complete at least one open, not deleted descendant with the default choice. This SHALL hold for every such completion: a checkbox, a key, a swipe, a menu, the command palette, the bulk action on a selection, "Complete this occurrence" when it ends the series, a drop on a panel whose on-drop rule completes the task (`custom-views` "Dropping a card applies the rule"), a task ticked on the Done step of Close the day, "Close the day" itself when a task is decided as done, and a complete link, which asks in its own dialog (`web-app` "A link that completes a task").

The question SHALL name the number of tasks that "Complete all" would complete beyond the ones the person completed or selected ("Complete 3 open subtasks too?", "Complete 1 open subtask too?"): the open, not deleted descendants, at every depth, of the tasks that complete as plain tasks, each counted once, and none that is itself selected. A task that is already completed, or that moves to its next occurrence, adds none. The question SHALL offer "Complete all", "Only this task" ("Only these tasks" for several) and "Cancel". "Complete all" SHALL write what the completion writes with the default choice. "Only this task" SHALL write what it writes with `keep`. "Cancel", Escape or dismissing the question SHALL write nothing: no completion, no other part of an on-drop rule or of Close the day's batch, no end of a running time entry; every task, card and decision SHALL stay as it was. A selection and "Close the day" SHALL ask once, and the answer SHALL apply to all of it.

A completion without such a descendant, a reopening, and a repeating task that moves to its next occurrence SHALL not ask. The question and its answers SHALL work offline, from local data. While the question is open, its number SHALL follow the local data. The answer SHALL apply to the subtasks as the device holds them when it is given, as one batch with one Undo, and SHALL converge like any completion.

#### Scenario: Complete all
- **WHEN** the preference is `ask`, the user ticks "Clean the house" with three open subtasks and chooses "Complete all"
- **THEN** all four tasks gain a completion time in one batch, and one Undo reopens them

#### Scenario: Only this task
- **WHEN** the preference is `ask`, the user ticks "Clean the house" with three open subtasks and chooses "Only this task"
- **THEN** only "Clean the house" gains a completion time, and the three subtasks stay open and are kept

#### Scenario: Cancel
- **WHEN** the preference is `ask`, the user ticks "Clean the house" with open subtasks while its time entry runs, and presses Escape at the question
- **THEN** "Clean the house" and its subtasks stay open, the entry keeps running and no operation is written

#### Scenario: Cancel in Triage
- **WHEN** the preference is `ask`, the user completes "Clean the house" with open subtasks in Triage and chooses "Cancel"
- **THEN** Triage still shows "Clean the house" and no operation is written

#### Scenario: Cancel in Focus
- **WHEN** the preference is `ask`, the user completes "Clean the house" with open subtasks while its focus session runs, and chooses "Cancel"
- **THEN** the session keeps running on "Clean the house" and no operation is written

#### Scenario: Nothing to ask about
- **WHEN** the preference is `ask` and the user completes a task whose subtasks are all completed
- **THEN** it completes at once without a question

#### Scenario: One open subtask
- **WHEN** the preference is `ask` and the user ticks a task with one open subtask
- **THEN** the question reads "Complete 1 open subtask too?"

#### Scenario: A selection
- **WHEN** the preference is `ask` and the user selects two parents with two open subtasks each and completes the selection
- **THEN** one question names four open subtasks, and the answer applies to both parents

#### Scenario: A mixed selection
- **WHEN** the preference is `ask` and the user completes a selection of an open parent with two open subtasks, one of those subtasks, a completed parent with a kept subtask, and a weekly task with an open subtask
- **THEN** the question names one open subtask, and "Complete all" completes exactly that one beyond the selection

#### Scenario: A series ended by hand
- **WHEN** the preference is `ask` and the user chooses "Complete this occurrence" on the last occurrence of a series with two open subtasks
- **THEN** the question names two open subtasks before the series is completed

#### Scenario: A repeating task moves on
- **WHEN** the preference is `ask` and the user ticks a weekly task with open subtasks that has a next occurrence
- **THEN** it moves to its next date without a question, and its subtasks are not completed

#### Scenario: A card dropped on a column that completes
- **WHEN** the preference is `ask`, the user drops "Clean the house" with three open subtasks on a panel whose rule completes the task and adds the label "done", and chooses "Only this task"
- **THEN** the task is completed and labelled in one batch, and the three subtasks stay open and are kept

#### Scenario: A drop cancelled
- **WHEN** the user drops the same card and chooses "Cancel"
- **THEN** the card is back in its column and no part of the rule is written

#### Scenario: Close the day
- **WHEN** the preference is `ask`, the user decides "Clean the house" with three open subtasks as done, another task as tomorrow, and activates "Close the day"
- **THEN** one question names three open subtasks; "Cancel" leaves the step and both decisions as they were with nothing written, and either answer writes the whole batch with one Undo

#### Scenario: Offline
- **WHEN** the preference is `ask`, the device is offline and the user answers "Only this task"
- **THEN** the task completes at once on this device, and the other devices follow after sync

#### Scenario: Two devices
- **WHEN** the preference is `ask`, device A answers "Complete all" offline while device B adds another subtask under the same parent offline, and both sync
- **THEN** the added subtask is open and kept on both devices

#### Scenario: A subtask arrives while the question is open
- **WHEN** the question names three open subtasks and a sync adds a fourth before the user answers
- **THEN** the question names four, and "Complete all" completes four

### Requirement: The question is a dialog
The question SHALL be a dialog named by its title, a bottom sheet on a phone, and SHALL be answerable by keyboard alone. When it opens, the focus SHALL be on "Only this task", so that Enter never completes a subtask. After "Cancel" the focus SHALL return to the control that opened the question; after an answer it SHALL go where it goes after a completion that asks nothing. The question, its buttons and the three options of the setting SHALL be in every interface language, the question with that language's plural forms. The dialog holds no data of its own: it works offline, and nothing about it syncs or needs to converge.

#### Scenario: Enter keeps the subtasks
- **WHEN** the preference is `ask` and the user completes "Clean the house" with a key and presses Enter at the question
- **THEN** only "Clean the house" is completed

#### Scenario: Focus after Cancel
- **WHEN** the user opened the question from a row's checkbox and chooses "Cancel"
- **THEN** the focus is on that checkbox again

#### Scenario: On a phone
- **WHEN** the question opens at a width of 360 px
- **THEN** it is a bottom sheet that shows the question and the three buttons without scrolling

### Requirement: Completions that do not ask
A completion that nobody makes by hand in the web app SHALL not ask and, with `ask`, SHALL complete the open subtasks as with the default: a series that ends without the person completing it (upkeep on a device), automation rules and routines, the agent tools (MCP, the REST agent routes and the in-app assistant on the device), `ot done`, a public link or task page, a notification or widget action, the native screens of the phone apps, and every client without this change. These completions SHALL work offline and converge as they do with the default choice.

#### Scenario: Nobody to ask
- **WHEN** the preference is `ask` and an AI assistant completes "Clean the house" through MCP
- **THEN** the task and its open subtasks are completed in one batch, without a question

#### Scenario: A native screen
- **WHEN** the preference is `ask` and the person ticks "Clean the house" on a native screen of the Android app
- **THEN** the task and its open subtasks are completed, without a question, with Undo

#### Scenario: A series that ends by itself
- **WHEN** the preference is `ask` and the upkeep on a device ends a series whose last occurrence has passed
- **THEN** the series and its open subtasks are completed without a question

#### Scenario: An older client
- **WHEN** a client without this change completes a parent while the preference is `ask`
- **THEN** it completes the open subtasks, as with the default

#### Scenario: An older client's setting
- **WHEN** a client without this change shows the setting while the preference is `ask`, and the user turns its switch off
- **THEN** it showed the switch as on, the preference is now `keep` on every device after sync, and no client asks

### Requirement: API clients read the choice
`GET /api/v1/me` SHALL carry `complete_subtasks`, the account's choice: `"keep"`, `"ask"`, or `"complete"` when the account never chose or holds a value the server does not know. A token limited to chosen workspaces SHALL get it too. `keep_open_subtasks` SHALL stay, true only for `keep`. The member is read-only here; the preference is written through sync like every preference, so a change on one device is in the answer as soon as the server has the op. A REST client that asks the question itself writes the answer as today, one `PATCH /api/v1/tasks/{id}` per task; no route changes.

#### Scenario: A client reads the choice
- **WHEN** an authenticated client calls `GET /api/v1/me` after the user chose "Ask each time"
- **THEN** the answer has `"complete_subtasks": "ask"` and `"keep_open_subtasks": false`

#### Scenario: Never chosen
- **WHEN** the account has never chosen, or holds a value the server does not know
- **THEN** the answer has `"complete_subtasks": "complete"`

#### Scenario: Without credentials
- **WHEN** a request without credentials calls `GET /api/v1/me`
- **THEN** the response is 401 `unauthorized` and carries no preference
