## MODIFIED Requirements

### Requirement: Completing a parent
Completing a parent SHALL also complete every open descendant, one completion operation per task, so the result converges on every device, unless the account chose to keep open subtasks: the synced preference `user_prefs.complete_subtasks` is empty by default (complete them) and `keep` completes only the parent; an unknown value reads as empty. Settings → General → Tasks SHALL offer the choice as one switch, "Complete subtasks with parent", on by default, with no helper text; the client SHALL NOT ask on each completion. The choice SHALL apply on every device after sync and offline as soon as it is made, and converge last-writer-wins. A bulk completion SHALL follow the same choice, and so SHALL every other completion the account makes: Close the day, a repeating task whose series ends, automation rules and routines, the agent tools (MCP, the REST agent routes and the in-app assistant on the device), `ot done` (whose `--subtasks=false` completes only the task), and a public link or task page (with its owner's choice). The REST collection route `PATCH /api/v1/tasks/{id}` SHALL keep completing only the task it names (API 1.x). Undo of a completion SHALL reopen every task that completion wrote. Reopening a parent SHALL reopen only the parent. Completing the last open subtask SHALL not complete the parent but SHALL offer a one-key action to complete it, unless the account chose to complete parents: the synced preference `user_prefs.complete_parent` is empty by default (offer) and `auto` completes the parent in the same batch as its last open subtask, so one Undo reopens both; an unknown value reads as empty. Settings → General → Tasks SHALL offer the choice as a second switch, "Complete parent after subtasks", off by default, with no helper text. With `auto`, a parent SHALL be completed when it is live and open, neither repeats nor is a habit, and every one of its live subtasks is completed once the batch is written (deleted subtasks do not count); the same rule SHALL then apply to its own parent. A subtask that repeats and rolls forward completes nothing above it. The choice SHALL apply on every device after sync and offline as soon as it is made, and converge last-writer-wins. It SHALL be followed by completions made in the apps (a list, the task panel, a key, a bulk completion, the phone apps and their widgets, which share the web engine) and by the agent tools' `complete_tasks` (MCP, the REST agent routes and `ot`, which go through them); the other server paths (automation rules and routines, CalDAV, public links and task pages) SHALL keep completing only what they name. Under concurrent edits, a subtask added to a parent that was completed on another device SHALL remain open and SHALL be kept ("Kept subtasks").

#### Scenario: Complete the parent
- **WHEN** the user completes "Plan trip" while two of its subtasks are open, with the default choice
- **THEN** "Plan trip" and both subtasks gain a completion time and appear in Completed

#### Scenario: Keep open subtasks
- **WHEN** the user has turned off "Complete subtasks with parent" and completes "Plan trip" while "Book hotel" is open
- **THEN** only "Plan trip" gains a completion time, and "Book hotel" stays open and is kept

#### Scenario: Undo either way
- **WHEN** the user completes "Plan trip" with either choice and activates Undo
- **THEN** "Plan trip" and every subtask the completion completed are open again, and nothing is kept

#### Scenario: An assistant completes a parent
- **WHEN** an AI assistant completes "Plan trip" through MCP while "Book hotel" is open, with the default choice
- **THEN** both are completed in one batch; with "Complete subtasks with parent" off, only "Plan trip" is, and "Book hotel" is kept

#### Scenario: Choice offline
- **WHEN** the device is offline and the user turns the switch off
- **THEN** the next completion on this device keeps open subtasks at once, and the other devices follow after sync

#### Scenario: Last subtask completed
- **WHEN** the user completes the only remaining open subtask of "Plan trip", with the default choice
- **THEN** "Plan trip" stays open showing "5/5" and a prompt offers to complete it with Enter

#### Scenario: Complete the parent with its last subtask
- **WHEN** the user has turned on "Complete parent after subtasks" and completes "Charger", the last open subtask of "Pack", itself the last open subtask of "Plan trip"
- **THEN** "Charger", "Pack" and "Plan trip" are completed in one batch, no prompt is shown, and one Undo reopens all three

#### Scenario: A repeating parent stays open
- **WHEN** the user has turned on "Complete parent after subtasks" and completes the last open subtask of the repeating "Weekly review"
- **THEN** "Weekly review" stays open and keeps its date

#### Scenario: An assistant completes the last subtask
- **WHEN** the choice is on and an AI assistant completes the last open subtask of "Plan trip" through MCP
- **THEN** "Plan trip" is completed in the same batch, and the result lists it as completed with its last subtask

#### Scenario: Concurrent complete and add
- **WHEN** device A completes "Plan trip" offline while device B adds subtask "Insurance" under it offline, and both sync
- **THEN** "Plan trip" is completed, "Insurance" is open and kept, and listed in the Subtasks of "Plan trip", on both devices
