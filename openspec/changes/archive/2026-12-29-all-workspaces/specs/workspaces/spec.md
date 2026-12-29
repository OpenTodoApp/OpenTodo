## MODIFIED Requirements

### Requirement: The current workspace on a device
Each device SHALL remember the current workspace (never synced; the default workspace on a device that has not chosen one, or whose chosen workspace is gone), or All workspaces (see "All workspaces"). The sidebar's header row SHALL be the workspace control: the current workspace's icon or colour and name, or "All workspaces", opening a switcher that lists, when the account has two or more workspaces, All workspaces first with its Today count, then the user's workspaces with their Inbox and Today counts, marks the current choice, and offers "New workspace" and "Manage workspaces". Outside All workspaces, every view, group, count, search and quick add SHALL show and act on the current workspace only, the command bar's search included (in All workspaces it searches every shown workspace and names each result's workspace): Inbox, Today, Upcoming, Calendar, Loop home, Next, Waiting, Anytime, Someday, Assigned to me, Completed, Updates, Trash, Filter, Review, Statistics, the Favourites, Projects, Labels and Filters groups, the labels overview, the archived projects list and the Plan. Switching SHALL keep the current view when it exists in the target (the Inbox stays the Inbox; Today, Upcoming and the Calendar pages stay when switching to or from All workspaces) and open the Inbox otherwise, or Today when the target is All workspaces. The switcher SHALL be reachable by keyboard from the sidebar and through the palette commands "Switch to workspace …" (one entry per workspace), "Switch to All workspaces" (with two or more workspaces) and "New workspace"; no default key SHALL be assigned.

#### Scenario: Switch keeps the view
- **WHEN** the user is in Today of "Personal" with 4 tasks and switches to "Work"
- **THEN** Today shows Work's tasks due today, the sidebar's groups show Work's projects and labels, Inbox and Today counts are Work's, and the header reads "Work"

#### Scenario: Switch from a project
- **WHEN** the user is in the project "Garden" of "Personal" and switches to "Work"
- **THEN** the Inbox of Work opens, and switching back to Personal opens Personal's Inbox (the device does not return to "Garden")

#### Scenario: Remembered per device
- **WHEN** the user switches to "Work", reloads the app, and opens the app on another device
- **THEN** this device opens in Work and the other device opens in the workspace it last used

#### Scenario: Chosen workspace gone
- **WHEN** the device last used a workspace the user has since left or deleted
- **THEN** the app opens in the default workspace and a toast says the workspace is no longer available

#### Scenario: Offline switch
- **WHEN** the device is offline
- **THEN** the switcher lists the cached workspaces with their counts and switching works, to All workspaces too

#### Scenario: Palette crosses workspaces
- **WHEN** the user is in "Personal", opens the palette and types the title of a task that lives in "Work"
- **THEN** the task is not listed; only in All workspaces does the same search list it, with "Work" as its marker, and picking it switches the device to Work and opens the task

#### Scenario: Keyboard only
- **WHEN** the user focuses the workspace control with the keyboard, presses Enter, moves with the arrows and presses Enter on "Work"
- **THEN** the device switches to Work and focus lands on the page heading

#### Scenario: One workspace
- **WHEN** the account has only its default workspace
- **THEN** the switcher and the palette offer no All workspaces choice

## ADDED Requirements

### Requirement: All workspaces
With All workspaces chosen, the device SHALL show Today, Upcoming and the Calendar pages (Day, Week, Plan, Month, Year) over the tasks of every counted workspace (see "Choosing the workspaces in All workspaces"), each task's workspace decided by the workspace rules, with each view's own rules and filters unchanged. The sidebar SHALL list only these three destinations with their counts. In these views a task's project chip SHALL carry its workspace's mark before the project's name, and a task without a project SHALL show its workspace's name where the project would be; no row property SHALL be added. Changing a task there (completing, rescheduling, dragging to a day or slot, editing in the task panel) SHALL write the same operations as in its own workspace and SHALL never write `workspace_id`. Quick add SHALL file into the default workspace's Inbox unless the person picks a project. Opening a project, label, saved view, task page, notification or any other destination SHALL switch the device to that item's workspace under "Links and notifications across workspaces"; a destination without an item, such as the Inbox, SHALL switch to the default workspace; pages that belong to no workspace, such as Settings and Help, SHALL keep All workspaces; opening a task in the panel from a combined list SHALL NOT switch. On a phone the tab bar SHALL keep its tabs, and the Inbox tab SHALL carry no count dot in All workspaces. The choice SHALL be device state only, never synced and never an operation, so it works offline; a device whose account has one workspace SHALL open the default workspace instead, without a toast. The REST API, CLI, MCP, export and native widgets SHALL be unchanged.

#### Scenario: The day across workspaces
- **WHEN** Personal has 2 tasks due today, Family 3, and the user chooses All workspaces in Today
- **THEN** Today lists the 5 tasks in its usual groups, each Family task's project chip carries Family's mark, the header reads "All workspaces" and the sidebar shows Today, Upcoming and Calendar only

#### Scenario: Reschedule in the Week
- **WHEN** in All workspaces the user drags a Family task to Thursday 10:00 in the Week, offline
- **THEN** the task's date and time change locally at once, the task stays in Family, and the change reaches Family's other members after sync like any reschedule

#### Scenario: Quick add
- **WHEN** in All workspaces the user quick adds "Call the plumber today" without a project
- **THEN** the task lands in the default workspace's Inbox, due today, and All workspaces' Today lists it at once

#### Scenario: Leaving through a project
- **WHEN** in All workspaces the user opens the project chip "House" of a Family task
- **THEN** the device switches to Family, the project House opens and a toast reads "Switched to Family"

#### Scenario: The phone's tab bar
- **WHEN** on a phone in All workspaces the user taps the Inbox tab
- **THEN** the bar keeps its tabs, the device switches to the default workspace and its Inbox opens with a toast naming the workspace, and the Inbox tab carried no count dot before

#### Scenario: Concurrent edits
- **WHEN** one device in All workspaces completes a Family task while another member's device in Family renames it, both offline, and both sync
- **THEN** every device shows the task completed with the new name, as with any two edits of one task

### Requirement: Choosing the workspaces in All workspaces
Settings → Workspaces SHALL show, on the General tab of every workspace when the account has two or more, a switch "Show in All workspaces", on by default. The choice SHALL be the synced preference `user_prefs.all_workspaces_hidden`: a JSON array of the ids of the workspaces left out, written as one operation locally first so it works offline, reaches the account's other devices with sync and converges by last-writer-wins. A workspace not in the array SHALL be counted, so a new workspace starts counted. A value that is not such an array SHALL read as nothing hidden and SHALL not be rewritten until the person changes a switch. Ids of deleted or unknown workspaces SHALL be ignored on read and kept on write. When every workspace is left out, All workspaces SHALL show empty views with one line, "No workspace is shown here.", and a link to Settings → Workspaces.

#### Scenario: Leave out a workspace
- **WHEN** the user turns off "Show in All workspaces" for Work, offline
- **THEN** Work's tasks leave All workspaces' Today, Upcoming and Calendar at once, one `user_prefs` operation is queued, and the user's other devices hide them after sync

#### Scenario: A new workspace
- **WHEN** the user had left out Work and then creates "Club"
- **THEN** Club's tasks show in All workspaces, and Work's still don't

#### Scenario: Unknown ids survive
- **WHEN** the stored value names a workspace this device has not received and the user leaves out Family here
- **THEN** the written value holds both ids

#### Scenario: Malformed value
- **WHEN** the stored value is `"work"`
- **THEN** every workspace is counted, and the value is unchanged until the user changes a switch

### Requirement: Feature switches in All workspaces
In All workspaces a feature's destinations, palette commands and `g` keys SHALL show when at least one counted workspace allows it and the person's own switch, where one exists, is on; the Calendar pages SHALL show only the tasks of counted workspaces that have Calendar on. Each task's rows, menus and panel SHALL follow the switches of the task's own workspace, as when it is opened from a link. Calendar events SHALL be shown in All workspaces unless hidden under the key `"*"` of `user_prefs.calendars_hidden`, written by the "Calendars" menu while All workspaces is chosen with the rule of "Calendars shown per workspace", so a calendar hidden in All workspaces stays shown in every workspace and the reverse.

#### Scenario: Calendar off in one workspace
- **WHEN** Family has Calendar off, Personal has it on, and the user opens the Week in All workspaces
- **THEN** the Week shows Personal's scheduled tasks and none of Family's, while Today still lists Family's tasks due today

#### Scenario: Calendar off everywhere counted
- **WHEN** every counted workspace has Calendar off
- **THEN** All workspaces' sidebar shows Today and Upcoming only, and opening `/calendar` shows "Calendar is off in these workspaces."

#### Scenario: A task follows its own switches
- **WHEN** Family has Time tracking off and Work has it on, and the user opens a Family task's menu in All workspaces
- **THEN** the menu offers no Start timer, and a Work task's menu does

#### Scenario: Hide a calendar in All workspaces
- **WHEN** in All workspaces the user unchecks the calendar Holidays in the Calendars menu
- **THEN** Holidays' events leave All workspaces' views, they still show in Personal, and one `user_prefs` operation is queued with the `"*"` entry changed and every workspace's entry unchanged
