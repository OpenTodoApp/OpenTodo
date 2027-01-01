# subtasks Specification

## Purpose
Defines nested subtasks: how a task references its parent, how trees are shown and navigated, how parent progress and completion behave, and how concurrent re-parenting converges without manual conflict resolution.

## Requirements

### Requirement: Parent task reference
A task MAY reference a parent task through the existing `parent_id` field, to any depth. A subtask SHALL belong to the same project as its parent; changing a parent's project SHALL change the project of every descendant, one operation per task. Parent changes SHALL apply locally first, work offline and converge under per-field last-writer-wins. A task whose parent is missing locally, deleted or completed SHALL be displayed at the top level of its project without any write, except an open task under a completed ancestor, which is kept ("Kept subtasks").

#### Scenario: Subtree follows the parent to a new project
- **WHEN** "Plan trip" with subtasks "Flights" and "Hotel" is moved from "Personal" to "Travel"
- **THEN** all three tasks are listed in "Travel" and none remain in "Personal", on this device now and on others after sync

#### Scenario: Parent not yet received
- **WHEN** a device receives a subtask's operations before its parent's operations
- **THEN** the subtask is shown at the top level of its project until the parent arrives, then nests beneath it, with no operation written

### Requirement: Create subtasks
The user SHALL be able to add a subtask from an "Add subtask" input in the parent's detail panel, by pressing `a` with a task selected in a list, by choosing Add subtask in the task's row menu in a project or the Inbox, from the "Add a subtask" line at the end of the parent's visible subtasks in a list that shows them ("Add-subtask line in lists"), and from a check-list line in the parent's notes with Make subtask (`rich-text-editing`). `a` SHALL open the add-subtask line under the selected writable row in the list layout of the Inbox, Today, Upcoming, Anytime, Someday, Completed, Assigned to me, projects, labels and places, whether selection came from a qualifying click, `j`/`k` or the arrow keys. This applies with either task-opening preference (`task-list-presentation` "A click selects the row, a second click edits its title"). `a` typed while a title or another field is being edited SHALL stay text in that field. A new subtask SHALL inherit the parent's project. Each of these lines, except Make subtask, SHALL read what is typed as quick add does while parsing is on for the device (`natural-language-capture`): its dates and times, deadline, start, priority, labels (a new name becomes a label), repeat, estimate, time spent, energy, part of the day, reminders, links and `&name` assignees SHALL be set and their words left out of the title. While the user types, each recognised span SHALL be tinted in the field with one dismissible chip per attribute under it, and a dismissed chip's words SHALL stay in the title. A `#name` SHALL not be read and SHALL stay in the title, so the subtask never leaves its parent's project (GitHub issue #3326), and a note under the line SHALL say that a subtask stays in its parent's project. Without such words, or with parsing off, it SHALL default to priority 4 and no due date, and SHALL appear beneath its parent immediately, including offline. It synchronizes when the device reconnects and converges through the existing creation operation. One made from a checked line SHALL be created completed.

#### Scenario: Add from the detail panel
- **WHEN** the user types "Book hotel" in the "Add subtask" input of "Plan trip" and presses Enter
- **THEN** "Book hotel" appears indented under "Plan trip" in the same project and the input stays focused for the next entry

#### Scenario: Add from the keyboard offline
- **WHEN** the device is offline, "Plan trip" is selected and the user presses `a`, types a title and presses Enter
- **THEN** the subtask is shown under "Plan trip", survives a reload and is uploaded when the network returns

#### Scenario: Click, then a
- **WHEN** the user clicks the title of "Plan trip" in Today with a mouse on a 1280 px screen and presses `a`, with the task page preference, and again with the side panel, and again in a project and in the Inbox
- **THEN** each time the add-subtask line opens under "Plan trip", and the title of "Plan trip" is unchanged

#### Scenario: Typing in the title
- **WHEN** the user is editing the title of "Plan trip" in place and types `a`
- **THEN** the letter is added to the title and no add-subtask line opens

#### Scenario: Add from the row menu
- **WHEN** the user presses and holds "Plan trip" on a phone, chooses Add subtask, types "Book hotel" and sends it
- **THEN** "Book hotel" appears under "Plan trip" and the line stays open for the next subtask

#### Scenario: Add from the list's add line
- **WHEN** "Plan trip" shows its subtasks in a project and the user types "Book hotel" in the "Add a subtask" line under them and presses Enter
- **THEN** "Book hotel" appears indented under "Plan trip", above the line, and the input stays focused for the next entry

#### Scenario: From a checked line
- **WHEN** the user chooses Make subtask on the checked line "Pack charger" in the notes of "Plan trip"
- **THEN** "Pack charger" appears under "Plan trip" as a completed subtask and the parent's progress counts it

#### Scenario: A typed line is read like quick add
- **WHEN** the user types "Book hotel tomorrow p1 #Work" in the "Add subtask" input of "Plan trip" and presses Enter
- **THEN** the subtask "Book hotel #Work" is due tomorrow with priority 1, in the project of "Plan trip"

#### Scenario: Attributes typed in the line
- **WHEN** the user types "Book hotel friday p1 every month #Travel" in the "Add subtask" input of "Plan trip", with a project "Travel", and presses Enter
- **THEN** a subtask "Book hotel #Travel" of "Plan trip" is created in the parent's project, due Friday, with priority 1 and the rule "every month", and before Enter "friday", "p1" and "every month" were tinted with a chip each, "#Travel" was not, and the note "A subtask stays in its parent's project" showed under the line

#### Scenario: Kept as text
- **WHEN** the user types "Call mum tomorrow" in the list's add-subtask line, dismisses the due chip and presses Enter
- **THEN** the subtask is titled "Call mum tomorrow" and has no due date

#### Scenario: Parsing off
- **WHEN** parsing is off on the device and the user adds the subtask "Pack p2"
- **THEN** it is titled "Pack p2" with priority 4 and no chip was shown

### Requirement: Nested display in lists
Project and Inbox views SHALL render subtasks indented beneath their parent, ordered by position within each level, with a per-device collapse toggle in the row's leading slot on parents (Left collapses, Right expands on the selected row). Every list SHALL reserve the same leading slot, so checkboxes align across tree and flat views.

#### Scenario: Indented tree
- **WHEN** "Plan trip" has subtasks "Flights" and "Hotel", and "Hotel" has subtask "Compare prices"
- **THEN** the project view shows "Plan trip", then "Flights" and "Hotel" indented one level, then "Compare prices" indented two levels

#### Scenario: Aligned across views
- **WHEN** the user switches from Today to the Inbox
- **THEN** the checkboxes of top-level tasks sit at the same horizontal position in both

### Requirement: Flat display in cross-project and date views
Views that span projects or filter by date SHALL list each matching task once, flat, with a breadcrumb naming its parent; a parent that does not itself match SHALL not be shown. Today and Upcoming with their Nest subtasks display option on, and Anytime, Someday and Assigned to me with theirs on (OpenSpec `builtin-view-options` "Nest subtasks in Today and Upcoming" and "Nest subtasks in Anytime, Someday and Assigned to me"), SHALL instead list a subtask under its parent when both are listed in the same group (for Anytime, Someday and Assigned to me, the same project group), and keep the flat row with its breadcrumb otherwise. In Today only, the same option can also show undated and future-dated direct subtasks beneath a regular task in a day group, following the eligibility and action rules in that requirement.

#### Scenario: Flat in Today
- **WHEN** only "Compare prices" is due today
- **THEN** Today lists "Compare prices" once with a breadcrumb "Hotel" and does not list "Plan trip" or "Hotel"

#### Scenario: Nested in Today
- **WHEN** Nest subtasks is on in Today and "Hotel" and its subtask "Compare prices" are both due today
- **THEN** Today lists "Hotel" with "Compare prices" indented under it, and does not list "Plan trip"

#### Scenario: Context in Today

- **WHEN** Nest subtasks is on in Today and "Hotel" is a regular Today row while its direct subtask "Compare prices" has no date
- **THEN** "Compare prices" renders as one contextual child and "Hotel" opens and collapses it with the existing tree controls

#### Scenario: Nested in Anytime
- **WHEN** Nest subtasks is on in Anytime and "Plan trip" and its subtask "Book flights" both have no date and are in "Home"
- **THEN** Anytime lists "Plan trip" with "Book flights" indented under it

#### Scenario: Parent not listed in Someday
- **WHEN** Nest subtasks is on in Someday and only the parked subtask "Book flights" is listed while "Plan trip" is not parked
- **THEN** Someday lists "Book flights" once at the top level with a breadcrumb naming "Plan trip" and does not list "Plan trip"

#### Scenario: Nested in Assigned to me
- **WHEN** Nest subtasks is on in Assigned to me and "Plan trip" and its subtask "Book flights" are both assigned to the user in "Home"
- **THEN** Assigned to me lists "Plan trip" with "Book flights" indented under it

### Requirement: Parent progress
A task with at least one non-deleted subtask SHALL show its progress as "completed/total" over its direct subtasks in list rows and in the detail panel, computed from local data so it is correct offline and updates live when a subtask changes on any device. A subtask's own subtasks SHALL count toward that subtask's progress, not its parent's; a deleted subtask SHALL count nowhere, and a completed parent SHALL keep showing the progress of its subtasks. In a list row and on a card the count SHALL be led by a small progress ring showing the share done, in the count's own colour, decorative, so assistive technology reads the count ("3 of 5 subtasks completed") and nothing more. The detail panel's Subtasks heading SHALL show the count, the bar and the share as a whole percentage ("60%", read "60% done"). When any live subtask at any depth has an estimate, the Subtasks heading SHALL also show what the subtasks at every depth are estimated at ("3h 45m estimated"), and, while some of that estimate is done and some is not, what is left of it ("3h left of 3h 45m"): completed subtasks count in the total and not in what is left, deleted ones count nowhere, and the task's own estimate is not in it. It SHALL change no estimate, total, statistic, filter or calendar, which keep using each task's own estimate. Progress and the subtasks' estimate are derived, never stored or synced, so they converge whenever the subtasks it counts converge.

#### Scenario: Progress indicator
- **WHEN** "Plan trip" has five direct subtasks of which three are completed
- **THEN** its row shows a ring three-fifths full and "3/5", and its panel's Subtasks heading reads "3 of 5" with the bar and "60%"

#### Scenario: Remote completion updates progress
- **WHEN** another device completes a fourth subtask and this device syncs
- **THEN** the row shows "4/5" and its ring four-fifths full without a page reload

#### Scenario: Nested subtasks count toward their own parent
- **WHEN** "Plan trip" has four direct subtasks, one completed, and its open subtask "Hotel" has two completed subtasks of its own
- **THEN** "Plan trip" shows "1/4" and "Hotel" shows "2/2" with a full ring

#### Scenario: Deleted subtask
- **WHEN** "Plan trip" has five subtasks, three completed, and one of the completed ones is moved to the Trash
- **THEN** its row shows "2/4" and its ring half full

#### Scenario: Offline
- **WHEN** the device is offline and the user completes a subtask
- **THEN** its parent's ring, count and percentage update at once

#### Scenario: What the subtasks are estimated at
- **WHEN** "Server deployment" is estimated at 30 minutes and its subtasks "Provision" (1 hour, with a subtask "Firewall" of 45 minutes) and "Deploy" (2 hours) are open
- **THEN** its Subtasks heading reads "3h 45m estimated", and its own estimate still reads 30 minutes

#### Scenario: What is left
- **WHEN** "Firewall" is completed, on this device or on another after sync
- **THEN** the heading reads "3h left of 3h 45m", offline as well

#### Scenario: No estimate below
- **WHEN** none of the subtasks of "Plan trip" has an estimate
- **THEN** its Subtasks heading shows no estimate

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

### Requirement: Move between parents
The user SHALL be able to change a task's parent with Tab (indent under the previous visible sibling), Shift+Tab (outdent to the grandparent or top level) and a "Parent task" picker in the detail panel that excludes the task itself, its descendants, completed and deleted tasks, and tasks of other projects. A move SHALL place the task last among its new siblings, apply locally at once, work offline and converge.

#### Scenario: Indent with Tab
- **WHEN** "Hotel" is selected directly below its sibling "Flights" and the user presses Tab
- **THEN** "Hotel" becomes the last subtask of "Flights"

#### Scenario: Outdent with Shift+Tab
- **WHEN** "Compare prices" (under "Hotel", under "Plan trip") is selected and the user presses Shift+Tab
- **THEN** "Compare prices" becomes the last subtask of "Plan trip"

#### Scenario: Picker excludes descendants
- **WHEN** the user opens the "Parent task" picker on "Plan trip"
- **THEN** "Flights", "Hotel" and "Compare prices" are not offered and "No parent" is

### Requirement: Cycle prevention for subtasks
A task SHALL never be displayed as its own ancestor. The client SHALL refuse a parent that is the task itself or a descendant; the REST API SHALL reject such a patch and a parent in another project with `invalid_input`. When concurrent moves on two devices still produce a cycle after sync, every device SHALL break it identically: the member whose parent field has the newest last-writer-wins clock is shown at the top level, no operation is written, and the user may move it again.

#### Scenario: API rejects a cycle
- **WHEN** an authenticated client patches "Plan trip" with `parent_id` set to its subtask "Hotel"
- **THEN** the response is 400 `invalid_input` and the parent is unchanged

#### Scenario: API requires authentication
- **WHEN** a request without credentials patches a task's `parent_id`
- **THEN** the response is 401 `unauthorized` and nothing changes

#### Scenario: Concurrent moves form a cycle
- **WHEN** device A makes "X" a subtask of "Y" offline while device B makes "Y" a subtask of "X" offline, and both sync
- **THEN** both devices show the task whose parent change has the newer clock at the top level with the other nested beneath it, and both remain reachable

### Requirement: Deleting a parent
Deleting a task SHALL also soft-delete every descendant, one tombstone operation per task, so the whole subtree stays deleted on every device after sync and remains in the export. A subtask deleted on one device while edited on another SHALL stay deleted.

#### Scenario: Delete a subtree
- **WHEN** the user deletes "Plan trip", which has three descendants
- **THEN** all four tasks gain a deletion time, disappear from every view and are present in the export with `deleted_at`

#### Scenario: Concurrent delete and edit
- **WHEN** device A deletes "Plan trip" offline while device B renames its subtask "Hotel" offline, and both sync
- **THEN** "Hotel" is deleted on both devices and carries the new title in the export

### Requirement: Paste several subtasks
Pasting text with at least two non-empty lines into an empty "Add subtask" field SHALL offer "Add N subtasks" and "Paste as one line", with the same line cleanup, preview, Escape behaviour and limit of 100 lines as a paste into quick add (`natural-language-capture`). Confirming SHALL create one subtask per line under the task, in the pasted order, each inheriting the parent's project with priority 4 and no due date, without parsing the line. The subtasks SHALL be written as one batch applied locally first, so they appear at once offline, upload together and converge like subtasks added one by one, and one Undo SHALL remove them all. The field SHALL keep the focus afterwards.

#### Scenario: Paste a packing list
- **WHEN** the user pastes "1. Passport\n2. Charger\n3. Tickets" into the Add subtask field of "Plan trip" and confirms
- **THEN** "Passport", "Charger" and "Tickets" appear in that order under "Plan trip", the parent's progress counts three open subtasks, and the field stays focused

#### Scenario: Subtask lines are not parsed
- **WHEN** the user pastes "Pack tomorrow\nBook taxi p1" into the Add subtask field and confirms
- **THEN** two subtasks are created with the titles "Pack tomorrow" and "Book taxi p1", with no due date and priority 4

#### Scenario: Offline subtasks
- **WHEN** the device is offline and the user pastes and confirms three lines in the Add subtask field
- **THEN** the three subtasks are shown under the parent at once, survive a reload and upload together when the network returns

### Requirement: Subtasks in a project's Later group
In a project's list, a subtask SHALL be listed where its top-level task is: when the top-level task is deferred or parked, the whole subtree SHALL be listed in the project's Later, nested under it as in the rest of the list, each subtask keeping its own dates and chips; when the top-level task is active, a deferred or parked subtask SHALL stay nested under its parent with its "Starts" or "Someday" chip. In a list grouped by section the subtree SHALL be in the Later of the top-level task's section (OpenSpec `start-dates` "Deferred tasks"), whatever the subtasks' own sections. Parents in Later SHALL fold like any other parent. Today, Upcoming, Someday and the sidebar counts SHALL keep deciding per task; Anytime follows "Subtasks follow their parent in Anytime". The placement SHALL be computed on the device from local data without any write, so it is the same offline and follows synced changes on every device.

#### Scenario: Parent deferred to Later
- **WHEN** "Paint the fence" with subtasks "Buy paint" and "Book the sprayer" (due tomorrow) is given a start date next week in the project "Home"
- **THEN** the Home list shows "Paint the fence" under Later with "Buy paint" and "Book the sprayer" indented beneath it, "Book the sprayer" still showing "Tomorrow", and neither subtask remains in the group the parent left

#### Scenario: Deferred subtask of an active parent
- **WHEN** "Plan trip" is due today and its subtask "Renew passport" has a start date next month
- **THEN** the project list shows "Renew passport" indented under "Plan trip" with its "Starts" chip, and the Later group does not list it

#### Scenario: Deferred on another device
- **WHEN** another device defers "Paint the fence" and this device syncs while the project is open
- **THEN** the parent and its subtasks move to Later together without a reload, and nothing is written by this device

#### Scenario: Subtree in its section's Later
- **WHEN** "Paint the fence" in the section "Garden" has the subtask "Buy paint" and is given a start date next week, in a project listed by section
- **THEN** "Garden"'s Later, once opened, shows "Paint the fence" with "Buy paint" indented beneath it, and no other section lists either

### Requirement: Add-subtask line in lists
In a list that renders subtasks as indented rows — a project's or the Inbox's tree, and Today and Upcoming with Nest subtasks on (subtasks "Nested display in lists" and "Flat display in cross-project and date views") — a task with at least one visible subtask SHALL offer an "Add a subtask" line at child indent directly after its last visible subtask: shown while the task is the selected row — and kept while its line holds focus — and out of the list and the tab order otherwise. The line SHALL be muted until used: a ghost row that becomes the same input `a` opens when clicked or activated, and returns to the ghost on Escape or when it loses focus empty. A task with no visible subtask — childless, or with its subtasks folded — SHALL show no line, nor SHALL a completed task, a read-only task or a departing row, matching the row menu's own rules; a viewer of a shared project SHALL see no line, and the lines SHALL hide while a drag runs so drop zones stay one-line rows. When several parents' visible subtasks end at the same row, each SHALL get its line at its own indent, innermost first. The line is not a task row: it does not count in progress or row positions, is not a `j`/`k` cursor stop, and writes through the same `createSubtask` ops as the other ways to add, so a subtask added from it appears offline at once and converges per field.

#### Scenario: Line under the last subtask
- **WHEN** "Plan trip" has subtasks "Flights" and "Hotel" in a project, and "Plan trip" is the selected row
- **THEN** a muted "Add a subtask" line shows indented under "Hotel", and clicking it opens the input focused

#### Scenario: Only the selected parent shows
- **WHEN** the pointer rests on "Hotel", the last visible subtask of "Plan trip", and "Plan trip" is not selected
- **THEN** no "Add a subtask" line shows; selecting "Plan trip" shows it under "Hotel"

#### Scenario: First line, second entry
- **WHEN** the user adds "Insurance" from the line and the input stays open
- **THEN** typing "Parking" and pressing Enter adds it as the next subtask, above the line

#### Scenario: No subtask list, no line
- **WHEN** "Buy milk" has no subtasks, or "Plan trip"'s subtasks are folded
- **THEN** no "Add a subtask" line shows under either

#### Scenario: Read-only parent
- **WHEN** "Plan trip" is completed, or belongs to a project shared with the user as viewer
- **THEN** its subtasks list shows no "Add a subtask" line

#### Scenario: Stacked lines
- **WHEN** "Plan trip" ends with "Hotel", which ends with its own subtask "Compare prices", and "Hotel" is the selected row
- **THEN** the row after it carries Hotel's line at its own indent, with "Plan trip"'s line behind it

#### Scenario: Escape returns the ghost
- **WHEN** the input opened from the line is empty and the user presses Escape or clicks away
- **THEN** the muted line returns, on Escape with its button focused, and nothing was written

### Requirement: Kept subtasks
An open, not deleted task with a live (not deleted) completed ancestor at any depth SHALL be **kept**. Kept is derived from synced fields, never stored or written, so it is the same on every device once `completed_at`, `deleted_at` and `parent_id` have converged, and offline it follows what the device holds. A kept task SHALL be left out of every list of open work and every count: project and Inbox lists, Today, Upcoming, Anytime and Someday, the calendar, filters and saved views, search and the command palette, sidebar and workspace counts, the app badge, progress shown in list rows, the briefing, the display and the phone widgets; and on the server, the agent tools' lists, search, Today summary and counts (MCP and the REST agent routes), `ot` lists and the weekly digest. A kept task SHALL fire no reminder, in the browser, on a phone or by push, while it is kept; a reminder due while kept SHALL fire once the task is no longer kept. A kept task SHALL stay listed with its state in its parent's Subtasks, where it can be opened, edited, completed, reopened and deleted, and `get_task` SHALL list it among the parent's subtasks. Reopening or deleting the parent (or moving the task out) SHALL end the kept state with no write. Open subtasks of completed parents that exist before this change, such as those created through MCP or REST, SHALL be kept by the same rule. A completed subtask of a completed parent is not kept.

#### Scenario: Out of lists and counts
- **WHEN** "Plan trip" is completed while "Book hotel", due today, stays open
- **THEN** "Book hotel" is not listed in Today or the project, the project's count and the badge leave it out, and a search for "hotel" does not find it

#### Scenario: In the parent's detail
- **WHEN** the user opens the completed "Plan trip"
- **THEN** its Subtasks lists "Book hotel" as open, and the user can open, edit and complete it there

#### Scenario: Reopen the parent
- **WHEN** the user reopens "Plan trip"
- **THEN** "Book hotel" is listed in Today and the project again and counts again, with no operation written for it

#### Scenario: Deeper levels
- **WHEN** "Plan trip" is completed and its open subtask "Hotel" has an open subtask "Compare prices"
- **THEN** both "Hotel" and "Compare prices" are kept

#### Scenario: No reminder while kept
- **WHEN** a reminder of "Book hotel" falls due while "Plan trip" is completed
- **THEN** no notification is shown on any device and no push is sent; after "Plan trip" is reopened the reminder fires

#### Scenario: An earlier orphan
- **WHEN** an agent completed "Plan trip" through MCP, which left "Book hotel" open, before this change
- **THEN** after the update "Book hotel" is kept and listed in the Subtasks of "Plan trip"

#### Scenario: The server agrees
- **WHEN** an AI assistant lists today's tasks or asks for the Today summary while "Book hotel" is kept
- **THEN** "Book hotel" is not in the answer, and `get_task` of "Plan trip" lists it among its subtasks

### Requirement: Copy subtasks to a project
The task menu of one or more tasks SHALL offer **Copy subtasks to project** when at least one of them has an open subtask. Picking a project (or no project, the Inbox), or typing a name and choosing Create for a new project, SHALL copy the open direct subtasks of the chosen tasks, in the tasks' order and then each one's own order, as new top-level tasks of that project, one per title, ignoring letter case and surrounding spaces, and leaving out titles the destination already has as open top-level tasks. A copy SHALL keep the title, notes, priority, labels and estimate, and SHALL carry no dates, repeat, assignee or subtasks. The chosen tasks and their subtasks SHALL NOT change. The copies, and the new project when one is created, SHALL be written as one undoable batch of ordinary ops, so it works offline and converges like any created task; one Undo removes them.

#### Scenario: A shopping list from recipes
- **WHEN** the user selects Lasagna (Ground beef, Tomato sauce, Cheese) and Roast pork (Pork roast, Cheese, and a completed Potatoes), chooses Copy subtasks to project and creates "Shopping"
- **THEN** the new project Shopping has Ground beef, Tomato sauce, Cheese and Pork roast, and both recipes keep their subtasks

#### Scenario: Filling an existing list
- **WHEN** the subtasks of Lasagna are copied to Groceries, which already has an open task "cheese"
- **THEN** only Ground beef and Tomato sauce are added

#### Scenario: Nothing to copy
- **WHEN** the chosen tasks have no open subtasks
- **THEN** the menu does not offer Copy subtasks to project

#### Scenario: Undo
- **WHEN** the user chooses Undo on the toast after copying into a new project
- **THEN** the copies and the new project are gone on every device

### Requirement: A subtask's own progress in the checklist
In a task's Subtasks checklist (the task panel, the task page and a row's details), a subtask that has subtasks of its own SHALL show their progress after its title, as a row in a list does: a 12 px ring and "done/total", read out as "1 of 2 subtasks completed". A subtask without subtasks SHALL show nothing. The count SHALL be read from the device's rows, work offline and change as soon as a nested subtask is ticked on any device.

#### Scenario: A subtask with a checklist of its own
- **WHEN** Renovate has the subtask Paint, and Paint has Walls (done) and Ceiling (open)
- **THEN** Renovate's checklist shows "1/2" after Paint, and nothing after a subtask without subtasks

### Requirement: Subtask dates and labels in a task's Subtasks
In the Subtasks list of a task, in the task panel, on the task page, on the phone task page and in an expanded row, each open subtask SHALL show after its title its do date, in the words and due-ladder tone of a list row (an earlier day in the danger tone), and, from 768 px, its labels, the first as a chip followed by "+n" for the others; below 768 px the title keeps the room and the date alone shows, as on a phone row. A subtask without a date or labels SHALL show nothing in their place, and a completed subtask SHALL show neither. Nothing SHALL be stored or written: the facts are read from the subtasks the device holds, offline included, and follow synced changes to their dates and labels.

#### Scenario: Date and label on a subtask
- **WHEN** a task's subtask "Paint" is due tomorrow and labelled "errand"
- **THEN** its line in the task's Subtasks reads "Paint", the chip "errand" and "Tomorrow"

#### Scenario: A subtask from an earlier day
- **WHEN** a subtask was due two days ago and is still open
- **THEN** its date is in the danger tone, as in the list

#### Scenario: Completed subtask
- **WHEN** the user completes "Paint"
- **THEN** its line shows neither the date nor the label

### Requirement: Subtasks follow their parent in Anytime
An open subtask SHALL be left out of Anytime while its parent, or any open task above it, is planned or blocked: it has a do-on date (past, today or ahead), a deadline, a start (Someday or any date, including one that has come) or a time sector of any period, or it is blocked by an open task. A completed task above SHALL NOT hold a subtask back. The subtask's own fields SHALL NOT be changed: a subtask with a date of its own SHALL be listed by that date as before, and an undated one SHALL return to Anytime by itself, with its own start, sector, dates and blockers, once no open task above it is planned or blocked, or it loses its parent. The parent itself SHALL be decided by its own fields as before, so an undated blocked parent stays in Anytime, dimmed. Today and Upcoming SHALL keep deciding per task, so the parent is listed on its day and no subtask is listed a second time for it. There SHALL be no setting for this. The rule SHALL be derived on the device from synced rows without any write, so it works offline and every device agrees once it has synced, and the agent tools and `ot` SHALL list Anytime by the same rule, checked by one shared set of test vectors.

#### Scenario: Parent parked in Someday
- **WHEN** "Learn the cello" with the undated subtask "Buy strings" is moved to Someday
- **THEN** Anytime lists neither, and "Buy strings" still has no start of its own

#### Scenario: Parent due tomorrow
- **WHEN** "Service the boiler", due tomorrow and repeating monthly, has the undated subtasks "Bleed the radiators" and "Check the pressure"
- **THEN** Anytime lists neither subtask, Upcoming lists "Service the boiler" tomorrow with its subtask progress, and neither subtask gets a due date

#### Scenario: Parent with only a deadline
- **WHEN** "Tax return" has a deadline next month, no do-on date, and the undated subtask "Find the receipts"
- **THEN** Anytime lists neither, and "Find the receipts" is listed again once the deadline is cleared

#### Scenario: Subtask with its own date
- **WHEN** "Plan trip" is due Friday and its subtask "Renew passport" is due Monday
- **THEN** Upcoming lists "Renew passport" on Monday and "Plan trip" on Friday, and Anytime lists neither

#### Scenario: Parent planned for next month
- **WHEN** "Paint the fence", with the undated subtask "Buy paint", is planned for Next month on 25 December
- **THEN** Anytime does not list "Buy paint", nor on 1 January while the parent stays planned for that month, and "Buy paint" still has no sector of its own

#### Scenario: Parent planned for this week
- **WHEN** "Paint the fence" is planned for This week and has the undated subtask "Buy paint"
- **THEN** Anytime does not list "Buy paint"

#### Scenario: Blocked parent
- **WHEN** the undated task "Launch" is blocked by the open task "Approve budget" and has the undated subtask "Write the post"
- **THEN** Anytime lists "Launch" dimmed and not "Write the post", and lists "Write the post" once "Approve budget" is completed

#### Scenario: Grandparent deferred
- **WHEN** a task's parent is undated and the parent's own parent starts next week
- **THEN** Anytime lists neither the task nor its parent, before or after that start, until the start is cleared

#### Scenario: Grandparent dated
- **WHEN** a task's parent is undated and the parent's own parent is due next week
- **THEN** Anytime lists neither the task nor its parent

#### Scenario: Changed on another device
- **WHEN** another device gives a parent a due date and this device syncs while Anytime is open
- **THEN** the parent's subtasks leave Anytime without a reload, and nothing is written by this device

### Requirement: Collapse and expand all subtasks of a project
A project's menu SHALL offer Collapse all subtasks and Expand all subtasks in the list layout while the project's list has a task with subtasks (GitHub issue #3707). Collapse all subtasks SHALL fold every such task, as folding each with ← would, and Expand all subtasks SHALL open them all. The fold SHALL stay on this device only, in the same per-device set as a fold by hand, written once for the whole project; it is neither synced nor an operation. A fold or an unfold of one task afterwards SHALL work as before.

#### Scenario: Fold a long picking list
- **WHEN** a project holds two tasks with subtasks and one without, and the user chooses Collapse all subtasks in its menu
- **THEN** both parents show only their title and progress, and Expand all subtasks shows their subtasks again

#### Scenario: Nothing to fold
- **WHEN** no task of the project has subtasks
- **THEN** the project's menu offers neither item

### Requirement: Turn a task into a project
A task the person may edit that has subtasks, outside a shared project and neither a repeating nor a habit task, SHALL offer **Turn into a project** in its menu. It SHALL create a project named as the task, below the task's project (at the top level from the Inbox, in the task's workspace), with the task's notes as its description; the task's subtasks SHALL become the project's top-level tasks, their own subtasks staying under them, without a section; the task SHALL go to the Trash. It SHALL be one step with Undo, written through the operation log.

#### Scenario: A trip becomes a project
- **WHEN** the task "Plan the trip" in Home has the subtask "Book the flights", which has "Pick the seats", and the person chooses Turn into a project
- **THEN** a project "Plan the trip" below Home holds "Book the flights" with "Pick the seats" under it, the task is in the Trash, and Undo puts it all back

#### Scenario: Not offered without subtasks
- **WHEN** a task has no subtasks, or is in a shared project
- **THEN** its menu has no Turn into a project

### Requirement: Subtasks at every depth in a task's Subtasks
In a task's Subtasks list (the task panel, the task page, the phone task page and an expanded row), a subtask that has subtasks of its own SHALL have a fold arrow before its checkbox, folded each time the task is shown. Opening it SHALL list its subtasks under it in their manual order, indented one step per depth, with the same checkbox, title, date, labels, own progress and waiting line as the first level, and the same fold arrow for their own subtasks, at every depth. Completed subtasks at any depth SHALL follow the list's Show completed. Ticking and opening a deeper subtask SHALL use the usual task operations. The heading's count and the move handle SHALL keep to the first level. Nothing SHALL be stored: the tree is read from the tasks the device holds, offline included, and follows synced changes.

#### Scenario: A subtask with its own
- **WHEN** Renovate has the subtask Paint, and Paint has Walls and Ceiling
- **THEN** Renovate's Subtasks shows Paint with a folded arrow and "0/2", and opening the arrow shows Walls and Ceiling under Paint, indented

#### Scenario: Tick a deeper subtask
- **WHEN** the user ticks Walls under Paint in Renovate's Subtasks
- **THEN** Walls is completed and Paint's count reads "1/2"

#### Scenario: Shown again
- **WHEN** the user opens Paint's arrow, closes the panel and opens Renovate again
- **THEN** Paint is folded
