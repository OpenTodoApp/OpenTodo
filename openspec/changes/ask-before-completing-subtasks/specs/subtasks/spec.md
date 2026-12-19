## MODIFIED Requirements

### Requirement: Completing a parent
Completing a parent SHALL also complete every open descendant, one completion operation per task, so the result converges on every device, unless the account chose to keep open subtasks or the person answered so when asked ("Asking before completing open subtasks"): the synced preference `user_prefs.complete_subtasks` is empty by default (complete them), `keep` completes only the parent and `ask` asks; an unknown value reads as empty. Settings → General → Tasks SHALL offer the choice as one control with the options "Complete them" (default), "Keep them open" and "Ask each time"; the client SHALL NOT ask unless the preference is `ask`. Every completion listed below that does not ask SHALL treat `ask` as empty. The choice SHALL apply on every device after sync and offline as soon as it is made, and converge last-writer-wins. A bulk completion SHALL follow the same choice, and so SHALL every other completion the account makes: Close the day, a repeating task whose series ends, automation rules and routines, the agent tools (MCP, the REST agent routes and the in-app assistant on the device), `ot done` (whose `--subtasks=false` completes only the task), and a public link or task page (with its owner's choice). The REST collection route `PATCH /api/v1/tasks/{id}` SHALL keep completing only the task it names (API 1.x). Undo of a completion SHALL reopen every task that completion wrote. Reopening a parent SHALL reopen only the parent. Completing the last open subtask SHALL not complete the parent automatically but SHALL offer a one-key action to complete it. Under concurrent edits, a subtask added to a parent that was completed on another device SHALL remain open and SHALL be kept ("Kept subtasks").

#### Scenario: Complete the parent
- **WHEN** the user completes "Plan trip" while two of its subtasks are open, with the default choice
- **THEN** "Plan trip" and both subtasks gain a completion time and appear in Completed

#### Scenario: Keep open subtasks
- **WHEN** the user has chosen "Keep them open" and completes "Plan trip" while "Book hotel" is open
- **THEN** only "Plan trip" gains a completion time, and "Book hotel" stays open and is kept

#### Scenario: Undo either way
- **WHEN** the user completes "Plan trip" with either choice and activates Undo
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
With `user_prefs.complete_subtasks` set to `ask`, a person who completes a task with at least one open, not deleted descendant in the web app, by its checkbox, a key, a menu, the command palette or a board move, SHALL be asked before anything is written. The question SHALL name the number of open descendants at every depth ("Complete 3 open subtasks too?") and offer "Complete all", "Only this task" and "Cancel". "Complete all" SHALL write what completing with the default writes; "Only this task" SHALL write what completing with `keep` writes; "Cancel", Escape or dismissing the question SHALL write nothing, stop no time tracking and leave the task open. Completing a selection SHALL ask once, counting the open descendants that are not themselves selected, and the answer SHALL apply to the whole selection. A task or selection without such a descendant, a reopening, and a repeating task that moves to its next occurrence SHALL not ask; a repeating task whose series ends SHALL ask. The question and both answers SHALL work offline from local data; the answer SHALL apply to the subtasks as the device holds them when it is given, as one batch with one Undo, and converge like any completion. It SHALL be reachable by keyboard, with the focus on "Complete all", and SHALL be a bottom sheet on a phone.

Completions where nobody can be asked SHALL not ask and SHALL complete the open subtasks: notification and widget actions, the native screens, Close the day, automation rules and routines, the agent tools, `ot done`, and public links and task pages.

`GET /api/v1/me` SHALL report the choice as `complete_subtasks` with `complete`, `keep` or `ask`, also to a token limited to chosen workspaces; `keep_open_subtasks` SHALL stay true only for `keep`.

#### Scenario: Complete all
- **WHEN** the preference is `ask`, the user ticks "Clean the house" with three open subtasks and chooses "Complete all"
- **THEN** all four tasks gain a completion time in one batch, and one Undo reopens them

#### Scenario: Only this task
- **WHEN** the user ticks "Clean the house" with three open subtasks and chooses "Only this task"
- **THEN** only "Clean the house" gains a completion time, and the three subtasks stay open and are kept

#### Scenario: Cancel
- **WHEN** the user ticks "Clean the house" with open subtasks and presses Escape at the question
- **THEN** "Clean the house" and its subtasks stay open and no operation is written

#### Scenario: Nothing to ask about
- **WHEN** the preference is `ask` and the user completes a task whose subtasks are all completed
- **THEN** it completes at once without a question

#### Scenario: A selection
- **WHEN** the user selects two parents with two open subtasks each and completes the selection
- **THEN** one question names four open subtasks, and the answer applies to both parents

#### Scenario: Nobody to ask
- **WHEN** the preference is `ask` and an AI assistant completes "Clean the house" through MCP
- **THEN** the task and its open subtasks are completed in one batch, without a question

#### Scenario: Offline
- **WHEN** the device is offline and the user answers "Only this task"
- **THEN** the task completes at once on this device, and the other devices follow after sync

#### Scenario: Two devices
- **WHEN** device A answers "Complete all" offline while device B adds another subtask under the same parent offline, and both sync
- **THEN** the added subtask is open and kept on both devices

#### Scenario: An older client
- **WHEN** a client without this change completes a parent while the preference is `ask`
- **THEN** it completes the open subtasks, as with the default

#### Scenario: A client reads the choice
- **WHEN** an authenticated client calls `GET /api/v1/me` after the user chose "Ask each time"
- **THEN** the answer has `complete_subtasks` `ask` and `keep_open_subtasks` false

#### Scenario: Without credentials
- **WHEN** a request without credentials calls `GET /api/v1/me`
- **THEN** the response is 401 `unauthorized`
