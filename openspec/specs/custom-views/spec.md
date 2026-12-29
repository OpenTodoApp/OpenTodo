# custom-views Specification

## Purpose
Defines saved views: named filter queries with grouping and sort options that sync between devices, can be pinned to the sidebar, chosen as a device's start view, and composed into simple dashboards.

## Requirements

### Requirement: Saved view entity
A saved view SHALL have a name, a query string in the filter grammar, a kind (`list` or `dashboard`), a grouping, a sort field and direction, a pinned flag, a position, a colour, for dashboards an ordered list of panel view ids, for list views an optional on-drop rule (see "On-drop rule") and display options (a layout, `list` or `board`; whether completed matches are listed; the row properties it hides; see "Display panel"), creation time, optional deletion time and an additive `workspace_id` (absent or null means the default workspace). Views SHALL be edited as operations applied locally first so they work offline and SHALL converge under per-field last-writer-wins; the on-drop rule is one field and converges as a whole. Unrecognised option values received by sync SHALL fall back to defaults without being rewritten (an unknown layout reads as `list`, an unknown hidden property is ignored), a view written before the display options existed SHALL read as the list layout with completed matches hidden and every property shown, and a rule key a client does not know SHALL be kept in the row and ignored. A view SHALL be listed, pinned and evaluated within its workspace only: its query matches the tasks of that workspace, and a dashboard's panels that name views of another workspace are shown as unavailable.

#### Scenario: Save offline, appears elsewhere after sync
- **WHEN** the device is offline and the user saves the query `@work & due <= tomorrow & p1` as "Work tomorrow"
- **THEN** the view is available immediately on this device in the current workspace and appears on other devices after the network returns

#### Scenario: Concurrent edits to different options
- **WHEN** device A changes a view's grouping offline while device B changes its sort offline, and both sync
- **THEN** every device shows the new grouping and the new sort

#### Scenario: Concurrent edits to one rule
- **WHEN** device A sets a column's rule to "priority 1" offline while device B sets the same column's rule to "add label errand" offline, and both sync
- **THEN** every device shows the rule written with the greater timestamp, whole, and the other rule is absent on every device

#### Scenario: Older client receives a rule
- **WHEN** a device running a client without on-drop rules syncs a view carrying one
- **THEN** it shows the view as before, keeps the field in its data, and a later edit of the view's name from that device does not remove the rule

#### Scenario: Evaluated in its workspace
- **WHEN** "Personal" and "Work" each have a task with priority 1 due tomorrow and the user opens the view "p1 & due <= tomorrow" saved in Work
- **THEN** only Work's task is listed

#### Scenario: Opened from another workspace
- **WHEN** the user is in "Personal" and opens a Work view from the palette
- **THEN** the device switches to Work and the view is shown with Work's tasks

#### Scenario: Display options converge
- **WHEN** device A switches "Waiting" to the board layout offline while device B hides the estimate on its rows offline, and both sync
- **THEN** every device shows "Waiting" as a board whose cards leave out the estimate

#### Scenario: View from before display options
- **WHEN** a device opens a view whose row has no layout, completed or hidden-properties field
- **THEN** it is shown as a list of open matches with every row property, and nothing is written to the view

### Requirement: Save and edit a view from the Filter view
The New view page (see `filter-queries` "Filter view") SHALL offer "Save as view" in its header (button, and `s` when focus is in the result list). It SHALL turn the header into a card in place, holding a name field with focus, Cancel and Save view, while the conditions, the display options and the results stay on screen; Enter saves, Esc cancels, and an empty name or a failed save shows its message under the name. Saving SHALL create a pinned view with the current query, grouping, order and display options and open it.

Opening a saved view SHALL show its conditions as chips in the toolbar (see "Toolbar filter chips"). The filter panel SHALL hold the same visual builder as the New view page and the query in an editable input; it is closed by default on a saved view and opened with the toolbar's filter button, a chip, "Filter" or `/`, and the choice is kept per device. Changing the query, in the input or in the builder, SHALL update the view after confirmation (Enter or Save); until then the panel's count shows how many tasks the changed query would match. A display option SHALL apply as soon as it is chosen. A saved view whose query no longer parses SHALL show the parse error and no results. The view stores only the query text, so a change made with the builder syncs and converges like a typed one; every edit is an operation that works offline.

#### Scenario: Save the current query
- **WHEN** the user runs a query on the New view page, presses `s`, types "Work tomorrow" in the card and presses Enter
- **THEN** "Work tomorrow" appears in the sidebar under "Views", it opens at `/views/<id>`, and it shows the same results with the same grouping and display options

#### Scenario: Cancel saving
- **WHEN** the user chooses "Save as view", types a name and presses Esc
- **THEN** the card closes, the header is back, no view is created and the query and results are unchanged

#### Scenario: Edit a saved query
- **WHEN** the user opens "Work tomorrow", opens the filter panel, changes the query to add `& !@waiting` and confirms
- **THEN** the view's results update, and the changed query is shown on other devices after sync

#### Scenario: Edit a saved query with the builder
- **WHEN** the user opens "Work tomorrow", opens the filter panel, adds the condition "Label is waiting" with Not set, and confirms with Save
- **THEN** the stored query ends with `& !@waiting`, the results update, and another device shows the same query text after sync

#### Scenario: Count before saving
- **WHEN** the user changes a saved view's query in the builder without confirming
- **THEN** the filter panel shows how many tasks the changed query matches, while the list still shows the saved query's results

### Requirement: Pinned views in the sidebar
Every saved view SHALL be listed in a "Views" group in the sidebar, in the sidebar's single scroller, ordered by position, and SHALL be reorderable from its menu. With the default sidebar counts preference a sidebar view row SHALL show no count; with every count on (`appearance-preferences` "Sidebar counts preference") a list view's row SHALL show its open-match count, as `app-shell` "Sidebar structure" describes, and a dashboard's row none. The open-task count, computed locally, SHALL always be in the row's accessible name ("Waiting, 2 open tasks"), on the Views overview opened with `g v` and the group's "All" action, and in the view's page header. A saved view whose query no longer parses SHALL keep an error mark on its row with the message in its accessible name, in place of any count. The Views group SHALL start closed on a device that has not stored a state for it, and SHALL be hidden until the user has a saved view. A pinned saved view SHALL also appear in the sidebar's Favourites group, where "Pin to sidebar" sets its pinned flag and its favourites entry together and unpinning clears both; the Favourites row follows the same count rule. The sidebar SHALL reflect pins, order and renames from other devices after sync, and counts SHALL update live from local data without a reload.

#### Scenario: Count and order
- **WHEN** the user has saved "Work tomorrow" (4 open matches) and "Waiting" (2) and moves "Waiting" first
- **THEN** the Views group shows "Waiting" above "Work tomorrow" with no visible numbers, their accessible names read "Waiting, 2 open tasks" and "Work tomorrow, 4 open tasks", the Views overview lists "Waiting 2" above "Work tomorrow 4", and the order is the same on other devices after sync

#### Scenario: Count in the header, not the row
- **WHEN** the user opens "Work tomorrow" from the sidebar
- **THEN** the page header's meta reads "4", the sidebar row stays without a number, and completing one match changes the header to "3" and the row's accessible name to "Work tomorrow, 3 open tasks" without a reload

#### Scenario: Pin to Favourites
- **WHEN** the user chooses "Pin to sidebar" on "Waiting"
- **THEN** "Waiting" appears in the Favourites group without a visible count, stays listed in the Views group, and its pinned flag reads true through the API

#### Scenario: Unpin
- **WHEN** the user unpins "Waiting"
- **THEN** it leaves the Favourites group and is still listed in the Views group and the Views overview

#### Scenario: Closed on a new device
- **WHEN** a user with three saved views signs in on a new device
- **THEN** the Views group header reads "Views 3" with no rows under it, opening it lists the three rows, and the choice is remembered on that device only

#### Scenario: Every count on
- **WHEN** every sidebar count is on and the user completes one of the 4 matches of "Work tomorrow"
- **THEN** its sidebar row changes from "4" to "3" without a reload, and the board "Week" in the same group shows no number

### Requirement: Saved filters and boards in the user interface
The user interface SHALL call saved views "views" and dashboards "dashboards", so that "board" only names a project's board layout: the sidebar group, the primary destination and the overview are "Views", the overview's sections are "Built-in views", "Saved views" and "Dashboards", its actions are "New view" and "New dashboard", the page that builds a new query is "New view" with no other heading over its filter panel, and a view's header reads "Views › <name>", where "Views" opens the overview. The addresses SHALL be `/views` (the overview), `/views/new` (the New view page, with an optional `?q=` query) and `/views/<id>` (a view or a dashboard). The earlier addresses `/filter` and `/view/<id>` SHALL keep working and SHALL be replaced in place by the new ones without adding a history entry. Data, operations, the API and the export keep their names (`view`, `kind: dashboard`, `/api/v1/views`); the query language stays "filter queries", and the conditions of a view are its filter.

#### Scenario: Group name
- **WHEN** the user looks at the sidebar
- **THEN** the group is titled "Views" and its overview page is titled "Views" with "Built-in views", "Saved views" and "Dashboards" as its sections

#### Scenario: One name for the New view page
- **WHEN** the user opens New view
- **THEN** the header reads "Views › New view", and the filter panel under it shows how many tasks match with no "Filter" heading

#### Scenario: View header
- **WHEN** the user opens "Waiting for"
- **THEN** the header reads "Views › Waiting for", and choosing "Views" opens the overview

#### Scenario: Old address
- **WHEN** the user opens a bookmark to `/view/<id>` or `/filter`
- **THEN** the view or the New view page opens and the address bar shows `/views/<id>` or `/views/new`, and Back leaves the app as before

### Requirement: Grouping and sort options
A list view SHALL group its results by project, due date, deadline, priority, label or none, and sort within groups by due date, priority, position, created time, deadline, title or a sortable Number or Date custom field, ascending or descending, as stored on the view; under a deadline sort or a custom-field sort, tasks without a value SHALL come last in either direction. A custom-field sort SHALL be stored as `field:<definition-id>` and resolve the selected definition's decrypted name on the device, then match live definitions case-insensitively among each task's applicable fields, including inherited parent-project fields. Definition IDs are non-content metadata, so the operation log SHALL NOT contain the field name. Renaming the selected definition SHALL keep the sort attached to its ID; a deleted or unavailable definition SHALL use the default order while retaining the ID. Equal custom-field values SHALL fall back to due date, priority, position and task id in that order. Defaults SHALL be grouping by project and sort by due date ascending with undated tasks last. Options SHALL be changeable from the view's display panel with the keyboard; sort direction is under More options. The New view page SHALL group and sort the same way, so a saved view shows what was seen before saving.

Grouping by due date SHALL show Earlier (before today), Today, Tomorrow, each later date and No date. Grouping by deadline SHALL show the same groups by each task's deadline, Earlier holding the deadlines before today (OpenSpec `task-list-presentation` "Words for tasks that are late"), and **No deadline** last; today SHALL be the user's logical today, which begins at their day start (OpenSpec `date-time-preferences`), and a task's due date SHALL play no part in it. The grouping SHALL be stored as the view's `group_by` `deadline`, written as an operation that works offline and converges per field by last-writer-wins; a client that does not know it SHALL show the view grouped by project without rewriting it. `/api/v1/views` SHALL accept `"group_by":"deadline"` on create and patch with the same authentication and error rules as every other option, and the export SHALL carry it unchanged. On the Board layout each deadline group SHALL be a column. A drag between deadline groups SHALL change the task's place in the view's own order and never its deadline, as between due-date groups.

#### Scenario: Sort by a custom Number field
- **WHEN** the user orders "Work tomorrow" by the Number field "WSJF", descending
- **THEN** each group shows tasks with the greatest WSJF value first and tasks without a value last

#### Scenario: Sort by a custom Date field
- **WHEN** the user orders "Work tomorrow" by the Date field "Review date", ascending
- **THEN** each group shows the earliest review date first and tasks without a value last

#### Scenario: Equal field values use the default order
- **WHEN** two tasks have the same value for the selected custom field
- **THEN** they are ordered by due date, then priority, then position and task id

#### Scenario: Group by due date
- **WHEN** the user sets grouping to due date on "Work tomorrow"
- **THEN** results are shown under "Earlier", "Today" and "Tomorrow" headings in that order

#### Scenario: Sort by priority descending within groups
- **WHEN** sort is set to priority with descending direction
- **THEN** within each group priority-1 tasks come first and priority-4 last

#### Scenario: Same order before and after saving
- **WHEN** the user groups the New view page's results by priority and orders them by title, then saves the view
- **THEN** the saved view shows the same groups in the same order

#### Scenario: Sort by deadline
- **WHEN** the user orders "Work tomorrow" by deadline
- **THEN** tasks with the nearest deadline come first and tasks without a deadline last

#### Scenario: Manual order after saving
- **WHEN** the user saves a view from the New view page and then chooses Order by Manual order on it
- **THEN** the view lists its tasks by their positions until the user moves one, after which the moved order is kept on the view

#### Scenario: Group by deadline
- **WHEN** today is 10 October and "Work" holds tasks with deadlines on 8, 10 and 11 October and one without a deadline, and the user sets grouping to deadline
- **THEN** results are shown under "Earlier", "Today", "Tomorrow" and "No deadline", in that order, whatever their due dates

#### Scenario: Deadline grouping after midnight
- **WHEN** the day starts at 04:00, it is 01:30 on 11 October and a task's deadline is 10 October
- **THEN** the task is under "Today", not "Earlier"

#### Scenario: Older client
- **WHEN** a view grouped by deadline syncs to a device whose client does not offer the grouping, and that device renames the view
- **THEN** that device shows the view grouped by project, and every device keeps the view's grouping by deadline after sync

#### Scenario: Grouping by deadline over the API
- **WHEN** a script PATCHes `{"group_by":"deadline"}` on a view with a bearer token, and then `{"group_by":"deadlines"}`
- **THEN** the first response is 200 with the view grouped by deadline, the second is 400 naming `view.group_by`, and a request without a token is 401

### Requirement: Start view per device
The user SHALL be able to choose any built-in or saved view, or a display route (OpenSpec `display-mode`: Today, Upcoming, a project or a saved view in display mode), as the start view that opens on launch. The choice SHALL be a per-device preference that persists across reloads and is not synced. If the chosen saved view or project is deleted, the device SHALL fall back to the Inbox.

#### Scenario: Open on a saved view
- **WHEN** the user sets "Work tomorrow" as the start view on their laptop and relaunches the app
- **THEN** "Work tomorrow" opens first on the laptop while the phone still opens on its own start view

#### Scenario: Deleted start view
- **WHEN** the start view is deleted on another device and this device syncs and relaunches
- **THEN** the Inbox opens and a notice explains the start view was removed

#### Scenario: Open in display mode
- **WHEN** the user chooses "Make this the start view on this device" on `/display/today?eink=1` and the tablet restarts
- **THEN** the app opens straight on that display with the same options, while other devices keep their own start view

#### Scenario: Display of a deleted project
- **WHEN** the start view is the display of a project that was deleted since
- **THEN** the Inbox opens with the notice that the start view was removed

### Requirement: Dashboards
A view of kind `dashboard` SHALL display up to six panels, each showing a chosen saved list view's name, open-task count and its first ten tasks with an "open view" action, laid out in a responsive grid that stacks on narrow screens. Panels SHALL be added, removed and reordered from the dashboard header, and Tab/Shift+Tab SHALL move between panels with `j`/`k` inside one. A panel whose view has an on-drop rule SHALL be a drop target for the cards of the other panels and SHALL show that it has a rule, with the rule's wording as its accessible description; a panel without a rule SHALL not accept drops. `Shift+→` and `Shift+←` SHALL move the selected card to the next or previous panel that has a rule, applying that rule (see "Dropping a card applies the rule"), and the card SHALL stay selected. A panel whose view was deleted SHALL show a placeholder instead of failing. The board SHALL render from local data offline; a drop SHALL work offline and converge like the field operations it writes.

#### Scenario: Morning review dashboard
- **WHEN** the user creates dashboard "Morning" with panels "Today p1", "Waiting" and "Errands"
- **THEN** three panels show the respective counts and first tasks, update live, and sync to other devices

#### Scenario: Panel view deleted
- **WHEN** "Errands" is deleted while it is a panel of "Morning"
- **THEN** the panel shows "View removed" with a remove action and the other panels work normally

#### Scenario: Panel without a rule is not a target
- **WHEN** the user drags a card over a panel whose filter has no on-drop rule
- **THEN** the panel does not light up as a target, and releasing the card there changes nothing

#### Scenario: Keyboard move between columns
- **WHEN** a card is selected in the first panel of a board whose second panel has the rule "priority 2", and the user presses `Shift+→`
- **THEN** the task's priority becomes 2, the card is shown selected in the second panel, and `Shift+←` back to a first panel without a rule does nothing

#### Scenario: Keyboard move skips panels without a rule
- **WHEN** a card is selected in the first of three panels, the second has no rule and the third has one, and the user presses `Shift+→`
- **THEN** the third panel's rule is applied and the card is selected there

### Requirement: Views API and export
The API SHALL expose `/api/v1/views` with list, get, create, patch and delete following the collection conventions: authentication required, soft delete, write-through to the operation log, unknown fields rejected. Create SHALL require a name and a query that parses; option values outside the allowed sets SHALL be rejected, except that sort_by SHALL also accept a custom-field sort in the form `field:<definition-id>` with a canonical UUID. The API SHALL preserve the ID without resolving or transmitting the field name; the client resolves it from local live definitions. layout SHALL be list or board, show_completed a boolean and hidden_props a list of row properties (date, project, labels, estimate, assignee, deadline, start, origin); a view created without them reads as the list layout with completed matches hidden and every property shown. on_drop SHALL be accepted on list views only, as null or an object whose keys and values are those of the on-drop rule, with label ids that exist and are not deleted and a section that belongs to the named project; it SHALL be replaced as a whole on patch. The export SHALL include a views array with deleted views, each view carrying on_drop.

#### Scenario: Create a view via the API
- **WHEN** a script POSTs `{"name":"Waiting","query":"@waiting","pinned":true}` to `/api/v1/views` with a bearer token
- **THEN** the response is 201 with the view including `id`, `position`, defaults for grouping and sort, `on_drop` null, and devices show it after their next sync

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials lists or creates views
- **THEN** the response is 401 `unauthorized`

#### Scenario: Invalid option value
- **WHEN** a create body sets `group_by` to "colour"
- **THEN** the response is 400 `invalid_input` and the view remains unchanged

#### Scenario: Create a view ordered by a custom field
- **WHEN** an authenticated client creates a view with sort_by set to `field:0a4f7d89-6c12-4b63-8a91-2e35c47d8091`
- **THEN** the API stores and returns the same field definition ID as the view's sort value

#### Scenario: Patch a view's custom-field order
- **WHEN** an authenticated client patches a view with sort_by set to `field:0a4f7d89-6c12-4b63-8a91-2e35c47d8091`
- **THEN** the API stores and returns the same field definition ID as the view's sort value

#### Scenario: Reject a custom-field name or malformed ID
- **WHEN** a create or patch body sets sort_by to `field:WSJF` or a malformed UUID
- **THEN** the response is 400 `invalid_input` and the view remains unchanged

#### Scenario: Set a rule via the API
- **WHEN** a script PATCHes `{"on_drop":{"priority":1,"due":"today"}}` on a list view with a bearer token
- **THEN** the response is 200 with the view carrying that rule, and a card dropped into a panel showing the view on any device after sync gets priority 1 and today's date

#### Scenario: Invalid rule
- **WHEN** a patch body sets `on_drop` to `{"priority":5}`, to `{"due":"friday"}`, to `{"add_labels":["<unknown id>"]}`, to `{"colour":"red"}`, or sets any rule on a view of kind `dashboard`
- **THEN** the response is 400 `invalid_input` naming the field and nothing is written

#### Scenario: Export carries rules
- **WHEN** the user downloads the export after giving a saved filter a rule
- **THEN** the view appears in `views` with its `on_drop` object, and views without a rule carry `"on_drop": null`

#### Scenario: Display options via the API
- **WHEN** a script PATCHes `{"layout":"board","hidden_props":["estimate"]}` on a list view with a bearer token
- **THEN** the response is 200 with the view carrying both values, and devices show the view as a board without estimates after their next sync

#### Scenario: Invalid display option
- **WHEN** a patch body sets `layout` to "grid" or `hidden_props` to `["colour"]`
- **THEN** the response is 400 `invalid_input` naming the field and nothing is written

### Requirement: View menu actions
Every saved view SHALL have one action menu, the same in the sidebar, the views overview, the view header and on dashboards, in the order of every object menu (`action-menus`): Rename, Appearance… (its icon), "Pin to sidebar" (or "Unpin from sidebar" while pinned, with the pin icon); Move up and Move down, each only where the view can go; a checkable "Start view on this device", and for a list view Display mode and "Make a routine"; then Delete view. Deleting SHALL require confirming a dialog stating that tasks are not affected. Pin, order and rename are operations that work offline and converge; the start view stays a per-device preference. A row of the views overview SHALL show the view's mark, its name, its open count (or its error mark) and its menu button, and SHALL NOT show its query, its number of panels or a separate pin button: pinning is the menu's "Pin to sidebar".

#### Scenario: Same menu everywhere
- **WHEN** the user opens the menu of "Waiting" from the sidebar and then from the view header
- **THEN** both menus list the same items in the same order, with the same pin wording and the same checked start view

#### Scenario: Start view is checked
- **WHEN** "Waiting" is the start view on this device and the user opens its menu
- **THEN** "Start view on this device" is checked; activating another view's item moves the check there and is not synced to other devices

#### Scenario: Delete needs confirmation
- **WHEN** the user chooses "Delete view" on "Waiting"
- **THEN** a dialog names the view and says its tasks are not affected, and the view is deleted only after "Delete view" is pressed, offline included

#### Scenario: Move within Favourites
- **WHEN** "Waiting" is pinned and second among the favourites, and the user chooses Move up from its menu in the Favourites group
- **THEN** it moves up among the favourites, its position among the saved filters is unchanged, and its menu there now offers Move down and no Move up

#### Scenario: A quiet overview row
- **WHEN** the user opens the views overview with the pinned view "Deep work" (query `@deep-work | p1`, 2 open tasks)
- **THEN** its row shows its mark, "Deep work", 2 and its menu button, with no query and no Pin or Unpin button, and its menu offers "Unpin from sidebar"

### Requirement: On-drop rule
A list view SHALL carry an optional on-drop rule of at most one choice per kind: `add_labels` and `remove_labels` (label ids), `priority` (1 to 4), `due` (`today`, `tomorrow`, `next-week`, `clear`, or `{in_days: n}` from 0 to 365 days after today; a drop keeps the due time), `start` (`someday`, `clear`), `section` (a project id and one of its sections or none) and `state` (`complete`, `reopen`). It SHALL be edited on the board, synced as one view field that works offline and converges whole by last-writer-wins, and SHALL act only on a drop.

#### Scenario: Edit a column's rule
- **WHEN** the user opens Arrange on a board, chooses Rule on the panel "Errands" and sets "add label errand" and "due today"
- **THEN** the panel shows that it has a rule, its description reads "Adds errand, due today", and the rule is present on other devices after sync

#### Scenario: Rule set offline
- **WHEN** the device is offline and the user gives a column the rule "priority 1"
- **THEN** a card dropped into that column at once gets priority 1, and both the rule and the priority change reach other devices after the network returns

#### Scenario: Rule names a deleted label
- **WHEN** a rule adds the label "errand" and that label is deleted afterwards
- **THEN** the rule editor shows the label as removed, a drop adds nothing for it, and the other parts of the rule still apply

#### Scenario: Day after tomorrow
- **WHEN** on Wednesday 2026-10-14 a task due 2026-10-22 at 09:30 is dropped on a column whose rule is `due: {in_days: 2}`
- **THEN** it is due Friday 2026-10-16 at 09:30

### Requirement: Dropping a card applies the rule
Dropping a card on a panel with a rule SHALL apply the rule to that task as one batch of ordinary field operations following the single-task rules (a completion rolls a recurring task forward and completes open subtasks; a date un-parks; a project change clears the section; labels are read just before being written and written whole), applied locally first, queued while offline, converging per field by last-writer-wins. A change the task already has SHALL not be written.

#### Scenario: Drop with several changes
- **WHEN** a task of priority 3 without a date is dropped on "Urgent and important", whose rule is priority 1 and due today
- **THEN** the task has priority 1 and today's date at once, and the task's history shows one change by this device

#### Scenario: Drop that completes a recurring task
- **WHEN** a weekly task is dropped on a column whose rule is "complete"
- **THEN** a completed occurrence is recorded and the task moves to next week, as pressing `c` on it would do

#### Scenario: Nothing to change
- **WHEN** a task that already has priority 1 and today's date is dropped on a column whose rule is priority 1 and due today
- **THEN** no operation is written, and the toast says the task already matched the rule

#### Scenario: Concurrent drop and edit
- **WHEN** a drop sets priority 1 on a task while another device changes its title offline, and both sync
- **THEN** every device shows the task with priority 1 and the new title

### Requirement: Drop feedback and undo
After a drop a toast SHALL name the column and the changes with an Undo control that restores the previous values as one new batch, offline-capable and convergent, skipping a field changed again since. When the task does not match the destination's filter after the rule, the destination SHALL keep showing the card, marked, until the user leaves the board or the task changes again, and the toast SHALL say so; nothing more is written. This held card is device interface state, never synced.

#### Scenario: Toast and undo
- **WHEN** a task is dropped on "Urgent and important" (priority 1, due today) and the user then presses `Ctrl`/`⌘`+`Z` while the toast "Moved to Urgent and important: priority 1, due today" is shown
- **THEN** the task has its previous priority and date (or none) on every device after sync, and a field changed again since is kept and named

#### Scenario: Still not matching after the rule
- **WHEN** a task with a deadline tomorrow is dropped on "Important, not urgent", whose filter excludes tasks with a deadline by tomorrow and whose rule is priority 2 and due next week
- **THEN** the rule is applied, the card stays shown in that panel marked as not matching until the user leaves the board or the task changes again, and the toast adds that the task does not match the column's filter

#### Scenario: Held card is local
- **WHEN** a held card is shown on one device and the user opens the same board on another device
- **THEN** the other device shows the task only where its filters match it

### Requirement: New board chooser
The **New dashboard** action on the Views page SHALL offer a choice between an empty dashboard and the built-in dashboard templates, each with a one-line description, before asking for a name. Creating from a template SHALL write its saved filters and the dashboard as ordinary view operations in one batch, in the current workspace (the same stamp a view saved there gets; none in the default workspace), applied locally first and working offline, so every part can be renamed, edited, unpinned or deleted afterwards.

#### Scenario: Empty board as before
- **WHEN** the user chooses New dashboard, then "Empty dashboard", and names it "Morning"
- **THEN** an empty dashboard "Morning" opens, as the New board action did before

#### Scenario: Template offline
- **WHEN** the device is offline and the user creates a dashboard from a template
- **THEN** the dashboard and its filters are usable at once on this device and appear on the user's other devices after the network returns

#### Scenario: Created in the current workspace
- **WHEN** the current workspace is Work and the user creates a dashboard from a template
- **THEN** the dashboard and its filters are saved in Work, and none of them is in the default workspace

### Requirement: Eisenhower matrix template
The Eisenhower matrix template SHALL create four unpinned saved filters over priority and date, each with its rule, and one pinned board of the four in matrix order: Urgent and important, Important, not urgent, Urgent, not important, Neither. Important SHALL mean priority 1 or 2 and urgent a due date or deadline by tomorrow; the two not-urgent quadrants SHALL leave out parked tasks. Each query SHALL parse under the published grammar on the client and the server.

#### Scenario: The four quadrants
- **WHEN** the template is created
- **THEN** the filters are **Urgent and important** `(p1 | p2) & (due <= tomorrow | deadline <= tomorrow)` with the rule priority 1, due today; **Important, not urgent** `(p1 | p2) & !(due <= tomorrow | deadline <= tomorrow) & !someday` with priority 2, due next week; **Urgent, not important** `!(p1 | p2) & (due <= tomorrow | deadline <= tomorrow)` with priority 3, due today; **Neither** `!(p1 | p2) & !(due <= tomorrow | deadline <= tomorrow) & !someday` with priority 4, due cleared

#### Scenario: Create the matrix
- **WHEN** the user chooses New board, then "Eisenhower matrix", keeps the name "Eisenhower" and confirms
- **THEN** the board opens with the four panels in matrix order, the four filters are listed under Saved filters unpinned, and the board is pinned to the sidebar

#### Scenario: Quadrants are exclusive
- **WHEN** the user has an open priority-1 task due today, a priority-2 task with no date, a priority-4 task due yesterday and a parked priority-3 task
- **THEN** the first three tasks each appear in exactly one quadrant (Urgent and important, Important, not urgent, Urgent, not important) and the parked task appears in none

#### Scenario: Re-plan by dragging
- **WHEN** the user drags the priority-4 task from "Urgent, not important" onto "Urgent and important"
- **THEN** the task gets priority 1 and today's date, leaves the source quadrant and shows in the destination, and Undo returns it

#### Scenario: Template parses on the server
- **WHEN** the four template queries are sent to `/api/v1/views` as list views
- **THEN** every one is accepted with 201

### Requirement: Convert a column rule into an automation rule
A board column's Rule dialog and a saved filter's action menu SHALL offer "Make a routine" (OpenSpec `automation-rules`; the Routines page's name for a rule), opening the rule editor with the actions set to the column's on-drop rule and the condition built from the structural terms of the filter's query (`#project`, `##project`, `@label`, `no labels`, `no project`, `p1`–`p4`, `no date`, `overdue`, `today`, `due <= today`, `blocked`, `habit`, `origin: kind`); any other term SHALL be named in the editor as not carried over. The trigger defaults to "a task is created" and the user chooses before saving. The saved filter and the board SHALL be unchanged by the conversion.

#### Scenario: Convert a quadrant
- **WHEN** the user opens Arrange on the Eisenhower board, chooses Rule on "Urgent and important" and then "Make a routine"
- **THEN** the rule editor opens with the actions "priority 1, due today" and the condition "priority 1, due today or overdue", and saving creates a rule without changing the column

#### Scenario: Term not carried over
- **WHEN** the filter's query is `@errand & search: "oat milk"` and the user converts it
- **THEN** the editor has the condition "label errand" and a line reading `search: "oat milk" cannot be used in a rule`

### Requirement: Display panel
A list view and the New view page SHALL offer a display panel, opened from the toolbar's display button, that changes how the results are shown and never which tasks match:
- **Layout:** List (rows under group bars) or Board (one column per group, the tasks as cards, the columns in the group order).
- **Rows:** One line or Detailed (OpenSpec `row-layouts`); the view's own choice, else the account's.
- **Group by** and **Order by:** the options of "Grouping and sort options".
- **Completed tasks:** Hide (default) or Show. Show lists completed matches too, as if the query were `(query) & (open | completed)`; a query that names a state itself (`completed`, `open` or a completion date) is unchanged. Sidebar and overview counts stay counts of open matches.
- **Show on rows:** one toggle per row property (date, project, labels, estimate, assignee, deadline, start, origin), all shown by default. A hidden property is left out of every row and card of the view, and the property column keeps no room for it; the task itself still shows every property.
- **Notes on cards:** shown only when Layout is Board, under "Show on rows": a switch, off by default, that shows the first two lines of each card's notes as plain text (OpenSpec `sections-and-boards` "Notes preview on cards"), stored on the view.
- **Nest subtasks:** shown only when Layout is List: a switch, off by default and stored on the view (`subtasks: "nested"`), that lists a matching subtask under its matching parent in the same group, indented with the fold arrow (folds per device), the top-level rows in the view's order and the subtasks in their manual order; a match whose parent is not in the group stays a row of its own with its parent's path. The view's manual order moves top-level rows only.
- **More options:** folded by default, holding the sort direction.

On a saved view every change SHALL be written to the view at once, as operations that work offline and converge per field; on the New view page the choices are kept with the page and saved with the view. The panel SHALL be a popover from 640 px and a bottom sheet below it, reachable and operable by keyboard, with every target at least 44 by 44 px on a coarse pointer.

#### Scenario: Board layout
- **WHEN** the user opens the display panel on "Waiting for", grouped by project, and chooses Board
- **THEN** each project becomes a column of cards in the group order, the choice is stored on the view, and other devices show the board after sync

#### Scenario: Show completed
- **WHEN** the user sets Completed tasks to Show on `@errand`
- **THEN** completed errands are listed with their open ones, struck through, while the sidebar's accessible name still counts only the open ones

#### Scenario: Hide a property
- **WHEN** the user turns off Estimate and Project under "Show on rows"
- **THEN** no row of the view shows an estimate or a project and the column keeps no room for them, while opening a task shows both

#### Scenario: Offline
- **WHEN** the device is offline and the user switches a view to the board layout
- **THEN** the board is shown at once and the change reaches other devices after the network returns

#### Scenario: Detailed rows for one view
- **WHEN** the account uses one-line rows and the user chooses Detailed in the display panel of "Urgent"
- **THEN** "Urgent" shows detailed rows, the choice is stored on the view, and the other lists keep one-line rows

#### Scenario: Notes on the cards of a view board
- **WHEN** the user opens the display panel of the board view "Client work" and turns on Notes on cards
- **THEN** every card of "Client work" with notes shows two lines of them, the choice is stored on the view, and the switch is not offered while the view's Layout is List

#### Scenario: Nest subtasks in a saved view
- **WHEN** a list view matching `p1` holds Plan trip and its subtask Book flights, and Buy seeds whose parent Garden does not match, and the person turns on Nest subtasks
- **THEN** Book flights is shown under Plan trip and folds with it, Buy seeds stays a row of its own naming Garden, and the view's `subtasks` is `nested` on every device

### Requirement: Toolbar filter chips
Under the header of a list view and of the New view page, a toolbar SHALL show the query's conditions as chips on the left, followed by "Filter", and the filter and display buttons on the right. A query whose top level is "All of these" SHALL show one chip per condition or group, in words ("Label is waiting", "Due on or before tomorrow", "Any of 2 conditions"), each with its property's icon and "Not" when negated; any other query SHALL show one chip for the whole query. A chip SHALL open the filter panel; "Filter" SHALL open it and start adding a condition. The chips only read the query and SHALL follow every change of it, including changes from other devices after sync. The toolbar SHALL be one row of chrome, wrapping its chips on a narrow screen.

#### Scenario: Chips of a query
- **WHEN** the user opens a view whose query is `@waiting & !@someday & (#Work | #Home)`
- **THEN** the toolbar shows "Label is waiting", "Not Label is someday" and "Any of 2 conditions", then "Filter"

#### Scenario: Add a condition from the toolbar
- **WHEN** the user chooses "Filter" on a view with the filter panel closed
- **THEN** the filter panel opens and the condition editor is shown for a new condition in the top group

#### Scenario: Chips follow sync
- **WHEN** another device adds `& p1` to the view's query and this device syncs
- **THEN** a chip "Priority is P1" appears without a reload

### Requirement: View icon
A saved view SHALL have an optional icon from the app's icon catalogue, an additive field that is null by default. A view without an icon, or with a name this client does not know, SHALL show the default icon of its kind. "Icon…" in the view menu SHALL offer the same icon picker as projects, including "No icon". The icon SHALL be shown wherever the view is listed with an icon: the Views group, Favourites, the Views overview, the command palette, and the view's page header once the view has an icon of its own (a header without one keeps today's look). The Start view choice is a plain list of names and shows none.

The icon is not content, so it is not encrypted. It is written offline through the outbox, converges by last-writer-wins on the field, and is included in the export. Sync SHALL accept any string, so a newer catalogue stays additive. The API SHALL accept `icon` on create and patch as null or a catalogue name, and reject anything else.

#### Scenario: Choose an icon
- **WHEN** the user opens the menu of "Waiting", chooses "Icon…" and picks "hourglass"
- **THEN** the hourglass replaces the default icon in the Views group and the Views overview and appears in the view's header on this device at once, and on the user's other devices after sync

#### Scenario: Offline
- **WHEN** the device is offline and the user sets an icon on a view
- **THEN** it shows at once, survives a reload, and reaches the other devices when the network returns

#### Scenario: Unknown icon from a newer client
- **WHEN** a device receives a view whose icon is a name its catalogue does not have
- **THEN** it shows the view's default icon and keeps the stored name unchanged

#### Scenario: Set through the API
- **WHEN** a script PATCHes `{"icon":"hourglass"}` on a view with a bearer token
- **THEN** the response is 200 with the view carrying the icon, and devices show it after their next sync

#### Scenario: Invalid icon
- **WHEN** a patch body sets `icon` to `"not-an-icon"` or to `42`
- **THEN** the response is 400 `invalid_input` naming `icon` and nothing is written

#### Scenario: Unauthenticated
- **WHEN** a request without credentials patches a view's icon
- **THEN** the response is 401 `unauthorized` and nothing is written

#### Scenario: In the export
- **WHEN** the user downloads the export
- **THEN** each view in `views` carries `icon`, null for views without one

### Requirement: Urgency order in views
A list view's display panel and the New view page SHALL offer **Urgency** in Order by, ordering within each group by score (OpenSpec `urgency-score`), most urgent first with `sort_dir` `asc` (the default direction, read by a client without the order as the view's own default order) and least urgent first with `desc`, the direction under More options, equal scores by due date, priority, position and id, and the score shown as in `list-display-options` "Urgency score shown with its order". It SHALL be stored as the view's `sort_by` `urgency`, written as an operation that works offline and converges per field, and a client that does not know it SHALL show the view's default order without rewriting it. `/api/v1/views` SHALL accept `"sort_by":"urgency"` on create and patch with the same authentication and error rules as every other option, and the export SHALL carry it unchanged.

#### Scenario: A view by urgency
- **WHEN** the user orders the view `@home & unblocked` by urgency and groups it by project
- **THEN** each project's group lists its most urgent task first, and other devices show the same order after sync

#### Scenario: Same order before and after saving
- **WHEN** the user orders the New view page's results by urgency and saves the view
- **THEN** the saved view shows the same order

#### Scenario: Set through the API
- **WHEN** a script PATCHes `{"sort_by":"urgency","sort_dir":"desc"}` on a list view with a bearer token
- **THEN** the response is 200 with the view carrying both values, and devices order the view least urgent first after their next sync

#### Scenario: Unauthenticated
- **WHEN** a request without credentials PATCHes `{"sort_by":"urgency"}` on a view
- **THEN** the response is 401 `unauthorized` and nothing is written

#### Scenario: Misspelled value
- **WHEN** a patch body sets `sort_by` to `"urgent"`
- **THEN** the response is 400 `invalid_input` naming `sort_by` and nothing is written

### Requirement: A cut view name stays readable
A view's name in its header ("Views › <name>", in the shell's bar below 768 px) SHALL stay on one line. While the name is cut it SHALL show in full on hover and on keyboard focus, and it SHALL be in the Tab order only while it is cut; its text SHALL be the whole name for assistive technology. This is presentation only and reads no data beyond the view's name.

#### Scenario: A long name on a phone
- **WHEN** the view "Deep work and everything else that matters" is open at 360 px
- **THEN** the bar shows "Views ›" and the name on one line, cut with an ellipsis, and focusing the name with Tab shows the whole name

#### Scenario: A short name
- **WHEN** the view "Waiting for" is open
- **THEN** the name is not a Tab stop and has no tooltip

### Requirement: Last used start view
The start view choices SHALL include "Last used", first and outside the groups of choices, which opens the device on the last list it showed. A list SHALL be a page of tasks or an overview of lists: a built-in list such as the Inbox, Today or Upcoming, a project, a label, a saved view, a calendar page (opened on today) or the Projects, Labels and Views overviews. A task page, Settings, a new view's query, Help, Notes, Focus, the rituals, search and dialogs SHALL not count, so the list under them stays the last one. The device SHALL keep one last list in local device state, never synced and never written as an operation, so it works offline and has nothing to converge, and SHALL record it only while Last used is its start view. When the app opens, the last list SHALL be checked against the current workspace: when it no longer exists (a deleted or archived project, a deleted label or saved view, a project no longer shared), belongs to another workspace, is a page of a feature the workspace switched off (the Calendar), or there is none yet, the Inbox SHALL open without a notice and the choice SHALL stay Last used. Like every start view it SHALL apply only when the app opens at its root; a deep link, a notification tap and a reload of another page SHALL keep their page.

#### Scenario: The last list reopens
- **WHEN** the start view is Last used, the user adds items to the "Groceries" project, closes the app and opens it again
- **THEN** "Groceries" opens

#### Scenario: A task page reopens its list
- **WHEN** the user opens a task from the "Packing" project, then Settings, and the app is closed there and opened again
- **THEN** "Packing" opens, not the task page or Settings

#### Scenario: A deleted project falls back
- **WHEN** the last list is a project that was deleted on another device, and this device syncs and opens again
- **THEN** the Inbox opens with no notice, and the start view is still Last used

#### Scenario: A deep link wins
- **WHEN** the start view is Last used and the app opens from a notification or a link to a task or another page
- **THEN** that task or page opens, not the last list

#### Scenario: A list of another workspace falls back
- **WHEN** the last list is the "Sprint" project in Work, and the app opens while Home is the current workspace
- **THEN** the Inbox opens with no notice

#### Scenario: Nothing recorded without Last used
- **WHEN** the start view is Today and the user opens projects and lists
- **THEN** nothing is written for the last list

### Requirement: All projects start view
The built-in start view choices SHALL include "All projects", which opens the device on the Projects page (its Active tab) that lists every project. Like every start view it SHALL be a per-device preference in local device state, never synced and never written as an operation, so it works offline and has nothing to converge, and it SHALL apply only when the app opens at its root or from the sidebar's Tasks space; a deep link, a notification tap and a reload of another page SHALL keep their page. The Projects page always exists, so this choice SHALL never fall back. Opened as the start view at launch, the page SHALL leave focus where the browser put it, so a shortcut typed at once works; opened any other way it SHALL focus its find field where a keyboard is likely. A stored start view value the app does not know SHALL open the Inbox without a notice, so an older version reading "All projects" opens the Inbox; from this version on, Settings SHALL show such a value as the Inbox.

#### Scenario: Open on all projects
- **WHEN** the user chooses "All projects" as the start view on their phone and opens the app again
- **THEN** the Projects page opens with the active projects, while the laptop still opens on its own start view

#### Scenario: A deep link wins
- **WHEN** the start view is All projects and the app opens from a notification for a task
- **THEN** that task opens, not the Projects page

#### Scenario: Shortcuts work right after launch
- **WHEN** the start view is All projects and the app opens on a desktop
- **THEN** the find field is not focused, so a single-key shortcut typed at once runs; opening Projects later from the sidebar focuses the find field

#### Scenario: An unknown start view falls back
- **WHEN** the device's stored start view is a value this version does not know
- **THEN** the app opens on the Inbox with no notice, and Settings shows the Inbox as the start view

### Requirement: Built-in views
The Views page SHALL list, before the saved views, the built-in views Waiting, Someday and Assigned to me (the last only while the user is a member of a shared project), each opening its own list at `/waiting`, `/someday` or `/assigned` with the same tasks as before. Each row SHALL have the saved views' trailing slots: its count, its Pin action, and the menu's width left empty, so the Pin actions line up; the page header carries no count, since each section bar has its own. A built-in view's page SHALL be titled "Views › <name>" like a saved view's, with Views marked current in the sidebar. A pinned built-in view SHALL be a Favourites entry of the kind `list` (`list:waiting`, `list:someday`, `list:assigned`) in the user's synced favourites, ordered and unpinned like any favourite; nothing else is written. A built-in view SHALL not be renamed, edited or deleted. Pins are written offline through the outbox and converge by last-writer-wins on the favourites list; a client that predates this change keeps a `list:` entry as an unknown kind.

#### Scenario: Pin Waiting
- **WHEN** the user chooses Pin on Waiting on the Views page
- **THEN** Waiting appears in the Favourites group on every device of that user after sync, opens `/waiting`, and the Views page offers Unpin

#### Scenario: Pinned offline
- **WHEN** the device is offline and the user pins Someday
- **THEN** Someday is in the Favourites group at once and the pin reaches the user's other devices once the network returns

#### Scenario: Rows line up
- **WHEN** the user opens the Views page with one saved view and three Someday tasks
- **THEN** Someday's row shows 3 and its Pin sits in the same column as the saved view's Pin

#### Scenario: Title of a built-in view
- **WHEN** the user opens Waiting from the Views page
- **THEN** its title reads "Views › Waiting", "Views" goes back to the Views page, and Views is current in the sidebar

#### Scenario: Assigned to me only when shared
- **WHEN** a user who shares no project opens the Views page
- **THEN** it lists Waiting and Someday, and no Assigned to me

### Requirement: A view's tasks over the API
The API SHALL expose `GET /api/v1/views/{id}/tasks`, answering the tasks a list view matches at the time of the request as `{tasks, warnings}`: each task in the shape of `GET /api/v1/tasks`, ordered by the view's `sort_by` and `sort_dir` with the app's ties (due, priority, position, id) and the view's manual order for `position`, and `warnings` naming unknown labels, projects, fields and workspaces. The server SHALL evaluate the query with the same rules as a device: open tasks only unless the query names a state or the view shows completed matches, tasks of the view's workspace (the default workspace when the view has none), and never tasks of archived projects or graduated habits; "today" is the user's logical today in the time zone their devices last reported. The route SHALL be read-only, writing no operation; a device's change is reflected once it has synced. It SHALL require authentication, SHALL answer 404 `not_found` for an unknown or deleted view, 400 `invalid_input` for a dashboard or a query that no longer parses, and 409 `encryption_enabled` for an end-to-end encrypted account. A workspace-limited token SHALL read only its own workspaces, including member names used to match a query. An out-of-scope view SHALL answer 404. Offline changes take effect after sync.

#### Scenario: A companion app shows a view
- **WHEN** a client with a bearer token asks for the tasks of a view `@errands` sorted by due date ascending
- **THEN** the response is 200 with the open errands of the view's workspace, dated ones first by date and undated ones last, none from an archived project

#### Scenario: Completed matches shown
- **WHEN** the view has `show_completed` on and its query names no state
- **THEN** completed matches are listed too, in the view's sort

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials asks for a view's tasks
- **THEN** the response is 401 `unauthorized`

#### Scenario: A dashboard
- **WHEN** a client asks for the tasks of a dashboard
- **THEN** the response is 400 `invalid_input` and the client asks each of its panels instead

#### Scenario: Encrypted account
- **WHEN** an end-to-end encrypted account's client asks for a view's tasks
- **THEN** the response is 409 `encryption_enabled`, since the server cannot read the query

#### Scenario: A restricted token reads a list
- **WHEN** a token for Work requests a list in Work and another in Home
- **THEN** the first returns only Work matches and the second answers 404

#### Scenario: The saved list's workspace is unavailable
- **WHEN** a client evaluates a saved list whose explicit workspace has been deleted or is outside the token's reach
- **THEN** the server answers 404 without widening the list to other workspaces

### Requirement: Group by workspace
A list view and the New view page SHALL offer **Workspace** under Group by when the account has more than one workspace, or when the view is already grouped by it. Grouped by workspace, each task SHALL be listed under the workspace it belongs to by the workspace rules (its project's workspace, else its parent task's, else its own), one group per workspace that holds a result, headed with the workspace's name and in the order the workspaces are listed; on the Board layout each group SHALL be a column. A drag between workspace groups SHALL change only the task's place in the view's own order, never its workspace. The grouping SHALL be stored as the view's `group_by` `workspace`, written as an operation that works offline and converges per field by last-writer-wins; a client that does not know it SHALL show the view grouped by project without rewriting it. `/api/v1/views` SHALL accept `"group_by":"workspace"` on create and patch with the same authentication and error rules as every other option.

#### Scenario: A view across two workspaces
- **WHEN** the user groups the view `(workspace: Home | workspace: Work) & no project & open` by Workspace
- **THEN** the results show a "Home" group and a "Work" group, each holding that workspace's tasks without a project

#### Scenario: One workspace
- **WHEN** the account has one workspace and the user opens a view's display panel
- **THEN** Group by does not offer Workspace

#### Scenario: Through the API
- **WHEN** a client patches a view with `"group_by":"workspace"` with a valid session
- **THEN** the response is 200 with `group_by` `workspace`, and an unknown value such as `"colour"` is still refused with 400 `invalid_input`

### Requirement: Group by assignee
A list view and the New view page SHALL offer **Assignee** under Group by when at least one other person shares a project with the user, or when the view is already grouped by it. Grouped by assignee, each task SHALL be listed once: the user's own tasks first under "You", then one group per other person, headed with their name (else their email) in alphabetical order, then "Other" for tasks assigned to someone the membership cache no longer knows, then "Unassigned"; only groups that hold a result SHALL show. On the Board layout each group SHALL be a column. A drag between assignee groups SHALL change only the task's place in the view's own order, never its assignee. The grouping SHALL be stored as the view's `group_by` `assignee`, written as an operation that works offline and converges per field by last-writer-wins; a client that does not know it SHALL show the view grouped by project without rewriting it. `/api/v1/views` SHALL accept `"group_by":"assignee"` on create and patch with the same authentication and error rules as every other option.

#### Scenario: A shared view by assignee
- **WHEN** the user, who shares a project with Zoe, groups the view `open` by Assignee
- **THEN** the results show "You", "Zoe" and "Unassigned" groups in that order, each with its tasks

#### Scenario: Nobody to share with
- **WHEN** no project of the user is shared and the view is not grouped by Assignee
- **THEN** Group by does not offer Assignee

#### Scenario: Through the API
- **WHEN** a client patches a view with `"group_by":"assignee"` with a valid session
- **THEN** the response is 200 with `group_by` `assignee`, and an unknown value such as `"colour"` is still refused with 400 `invalid_input`

### Requirement: Workspace on rows
When the user has more than one workspace, or while the view shows it, the "Show on rows" of a list view's display panel and of the New view page SHALL offer a Workspace toggle, off by default for every view, existing and new. Turned on, each row and card of the view SHALL show the name of the task's workspace with its mark, and the project cell SHALL then leave out the workspace mark it carries in All workspaces. The choice SHALL be stored on the view as the value `+workspace` in `hidden_props`, which otherwise names the hidden properties; the API SHALL accept it there. A build that does not know the value SHALL ignore it. The change SHALL be written as an operation that works offline and converges like every other display option.

#### Scenario: Off by default
- **WHEN** a user with the workspaces "Work" and "Home" opens an existing view
- **THEN** no row shows a workspace, and "Show on rows" offers Workspace turned off

#### Scenario: Turn it on
- **WHEN** the user turns on Workspace under "Show on rows" of a view matching tasks of both workspaces
- **THEN** each row shows "Work" or "Home", the view stores `+workspace` in `hidden_props`, and other devices show it after sync

#### Scenario: One workspace
- **WHEN** the user has one workspace
- **THEN** "Show on rows" does not offer Workspace

#### Scenario: API
- **WHEN** a script PATCHes `{"hidden_props":["+workspace"]}` on a list view with a bearer token
- **THEN** the view is updated, and `{"hidden_props":["+colour"]}` is rejected with 400

### Requirement: Project start view
The start view choices in Settings SHALL include a Projects group listing the current workspace's projects that are neither deleted nor archived, in the sidebar's order with each sub-project indented under its parent. A project start view SHALL open that project when the app opens at its root, as every start view does; a deep link, a notification tap and a reload of another page SHALL keep their page. It SHALL be kept in local device state, never synced and never written as an operation. When the project is deleted or archived, the Inbox SHALL open with the notice that the start view was removed and the choice SHALL return to the Inbox. When the project belongs to another workspace than the current one, the Inbox SHALL open without a notice and the choice SHALL stay.

#### Scenario: Open on a project
- **WHEN** the user chooses the "Home" project as the start view on their laptop and opens the app again
- **THEN** "Home" opens first on the laptop, while the phone still opens on its own start view

#### Scenario: A deleted project falls back
- **WHEN** the start view project is deleted on another device and this device syncs and opens again
- **THEN** the Inbox opens with the notice, and Settings shows the Inbox as the start view

#### Scenario: Another workspace
- **WHEN** the start view is the "Sprint" project in Work and the app opens while Home is the current workspace
- **THEN** the Inbox opens with no notice, and the start view is still "Sprint"

### Requirement: Tasks without a date first or last in a view
A saved view's Display options SHALL offer, under More options, **No date** with "At the bottom", the default, and "At the top", stored on the view as `undated` ("first" or empty; the views API also accepts "last") and applied like on a project page (`list-display-options` "Tasks without a date first or last") to the view's order by due date, deadline or a date field and to its grouping by due date or deadline.

#### Scenario: A view with undated tasks first
- **WHEN** the view "Errands" is grouped by due date and the user picks No date → At the top
- **THEN** its "No date" group comes first, and the view's API record reads `"undated": "first"`

### Requirement: Week ahead template
The Week ahead template SHALL create four unpinned saved filters over the due date, each with its rule, and one pinned board of the four in this order: **Today** `due <= today` (overdue included) with due today, **Tomorrow** `tomorrow` with due tomorrow, **Rest of the week** `due > tomorrow & due <= this week` with due in two days, and **Later** `due > this week` with due next week. Each query SHALL parse under the published grammar on the client and the server.

#### Scenario: Columns by due date
- **WHEN** on Wednesday 2026-10-14, with weeks from Monday, the board shows tasks due 2026-10-12, 2026-10-14, 2026-10-15, 2026-10-17 and 2026-10-22 and one undated task
- **THEN** the first two are in Today, then one each in Tomorrow, Rest of the week and Later, and the undated task is in none

### Requirement: Evaluate an unsaved task query
Authenticated clients SHALL be able to POST a non-empty `query` to `/api/v1/tasks/query`, optionally with `workspace_id` and `show_completed`. The response SHALL match a list with the same settings, including warnings and default sort. Omitting the workspace searches every visible workspace. A token SHALL see only its allowed workspaces, including in name lookups. The read creates no operations or view. Changes made offline converge into the results when synced.

#### Scenario: A preview matches the saved list
- **WHEN** a read token previews `available & p1` for Work
- **THEN** tasks and warnings match those of a saved list in Work with that query

#### Scenario: No credentials
- **WHEN** an anonymous client requests a preview
- **THEN** the server answers 401

#### Scenario: Invalid preview
- **WHEN** the query is blank or malformed
- **THEN** the server answers 400 and writes nothing

#### Scenario: Private data
- **WHEN** the workspace is unknown or outside the token's reach
- **THEN** the server answers 404 without resolving the filter

### Requirement: Task placement and availability over REST
Authenticated reads of `GET /api/v1/tasks` SHALL accept an optional `workspace_id` selecting the effective workspace and `include_state=true` requesting `task_state` keyed by returned task ID. State SHALL describe workspace, availability, dependency blocking, sequence waiting and the count of tasks blocked, using visible rows and the user's logical day. The server SHALL use its existing workspace, flow and dependency rules. Task responses SHALL omit dependency, parent and series links to tasks outside a token's workspace limit. This read writes no operations. Offline edits become visible after sync and devices converge through the usual operations.

#### Scenario: Inherited workspace
- **WHEN** a client asks for Work's tasks
- **THEN** the list includes Work's Inbox tasks, their subtasks and tasks of nested Work projects

#### Scenario: Dependencies outside a project filter
- **WHEN** a client requests state for a project and an open prerequisite is visible in another project
- **THEN** the dependent task is blocked and unavailable

#### Scenario: A prerequisite in another readable workspace
- **WHEN** a token can read Work and Personal and a Work task has only one blocker, an open Personal task
- **THEN** the Work task is blocked without a workspace filter and available with `workspace_id` set to Work, provided it is otherwise ready

#### Scenario: Hidden dependency
- **WHEN** a token limited to Work reads a Work task that depends on a personal task outside Work
- **THEN** the personal task ID is absent from the returned dependencies and the hidden task does not affect the reported availability

### Requirement: Calendar start view
The start view setting SHALL offer the calendar's pages, Day, Week, Month, Quarter and Plan, in a Calendar group after the built-in views, while the current workspace has the calendar (GitHub issue #3690). Chosen, the device SHALL open that page at today's date when the app opens at its root, as Last used opens a calendar page it remembered; in a workspace that switched the calendar off it SHALL open the Inbox without a notice, and the choice SHALL stay. A device whose start view is a calendar page SHALL still list the group while the calendar is off, so the setting shows what it holds. The choice is stored on the device, never synced, like every start view.

#### Scenario: The Week on launch
- **WHEN** this device's start view is Week and the app opens at its root
- **THEN** the calendar's Week opens

#### Scenario: Calendar switched off
- **WHEN** this device's start view is Week and the current workspace has switched the calendar off
- **THEN** the Inbox opens with no notice, and the start view is still Week
