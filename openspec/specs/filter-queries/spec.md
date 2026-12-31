# filter-queries Specification

## Purpose
Defines a small query language for selecting tasks by label, project, priority, date, state and text, evaluated entirely on the device from local data, with a documented grammar and predictable error messages.

## Requirements

### Requirement: Query grammar
A query SHALL be a boolean expression over terms combined with `&` (and), `|` (or), `!` (not) and parentheses, where `!` binds tightest, then `&`, then `|`. Whitespace between tokens SHALL be ignored. Names containing spaces or operator characters SHALL be written in double quotes. Matching of names and keywords SHALL ignore case. The grammar SHALL be published in the documentation and the client SHALL accept exactly that grammar.

#### Scenario: Precedence
- **WHEN** the user enters `@errand | @call & p1`
- **THEN** it is evaluated as `@errand | (@call & p1)`

#### Scenario: Grouping and negation
- **WHEN** the user enters `(@errand | @call) & !#Work`
- **THEN** tasks carrying either label and not in project "Work" are listed

#### Scenario: Quoted names
- **WHEN** the user enters `#"Client A" & @"follow up"`
- **THEN** the project named "Client A" and the label named "follow up" are matched, ignoring case

### Requirement: Custom field terms in the grammar
The grammar SHALL include a custom field term `name cmp value` and `no name` (OpenSpec `custom-fields`), where `name` is a bare word that is not a reserved word of the grammar, or any quoted name. Reserved words (`due`, `created`, `deadline`, `start`, `completed`, `no`, the keywords and `p1` to `p4`) SHALL keep their meaning, so a field with such a name is reachable only through its quoted name.

#### Scenario: Field term with a quoted name
- **WHEN** the user enters `"Order date" <= friday & cost > 100`
- **THEN** both terms are parsed as field terms and combined with `&`

#### Scenario: Reserved words stay reserved
- **WHEN** a project defines a field named "due" and the user enters `due <= tomorrow`
- **THEN** the term is the due-date term, and the field is reachable only through its quoted name

### Requirement: Label and project terms
`@name` SHALL match tasks carrying the label with that name. `#name` SHALL match tasks whose project has that name and `##name` SHALL also match tasks in that project's descendants. `no labels` and `no project` SHALL match tasks with an empty label array or no project. When several labels or projects share a name, the term SHALL match any of them.

#### Scenario: Label term
- **WHEN** the user enters `@errand`
- **THEN** every open task whose labels include the label named "errand" is listed and no other

#### Scenario: Project with descendants
- **WHEN** "Work" contains "Client A" and the user enters `##Work`
- **THEN** open tasks of "Work" and of "Client A" are listed, while `#Work` lists only tasks of "Work"

#### Scenario: Inbox tasks
- **WHEN** the user enters `no project & p1`
- **THEN** priority-1 tasks without a project are listed

### Requirement: Date terms
`due` and `created` SHALL accept `<`, `<=`, `=`, `>=`, `>`, `before` and `after` against a date expression: `today`, `tomorrow`, `yesterday`, a weekday name (next occurrence including today), an ISO date, `N days` / `N days ago`, or a period (see "Period date expressions"). Comparisons SHALL use the viewer's local calendar date; a task without a due date SHALL never match a `due` comparison. `no date`, `overdue`, `today` and `tomorrow` SHALL be keywords.

#### Scenario: Due by tomorrow
- **WHEN** today is 2026-10-10 and the user enters `due <= tomorrow`
- **THEN** open tasks due on or before 2026-10-11 are listed, including overdue ones, and tasks without a due date are not

#### Scenario: Weekday expression
- **WHEN** today is Saturday 2026-10-10 and the user enters `due = friday`
- **THEN** tasks due on 2026-10-16 are listed

#### Scenario: Relative creation date
- **WHEN** the user enters `created > 7 days ago & no date`
- **THEN** tasks created within the last seven days that have no due date are listed

### Requirement: Period date expressions
`this|last|next week`, `this|last|next month`, `N weeks ago` and `N months ago` SHALL be ranges of days in every date term; weeks SHALL start on the user's first day of the week, months SHALL be calendar months, and a day SHALL be a one-day range. Against a range, `=` SHALL match days within it, `<` days before it, `<=` up to its end, `>` after it and `>=` from its start. Stored queries SHALL keep the period; evaluation SHALL stay on the device and agree across the user's devices.

#### Scenario: This week with a Monday start
- **WHEN** the first day of the week is Monday, today is Friday 2026-10-16 and the user enters `due = this week`
- **THEN** open tasks due from 2026-10-12 to 2026-10-18 are listed

#### Scenario: This week with a Sunday start
- **WHEN** the first day of the week is Sunday, today is Friday 2026-10-16 and the user enters `due = this week`
- **THEN** open tasks due from 2026-10-11 to 2026-10-17 are listed

#### Scenario: Comparisons against a period
- **WHEN** today is 2026-10-16 and the user enters `due >= last month & due < this month`
- **THEN** open tasks due from 2026-09-01 to 2026-09-30 are listed, and `due <= last month` also lists those due earlier

#### Scenario: Month boundaries
- **WHEN** today is 2026-03-31 and the user enters `created = last month`
- **THEN** tasks created from 2026-02-01 to 2026-02-28 in the viewer's zone are listed, and `created = 2 months ago` covers 2026-01-01 to 2026-01-31

#### Scenario: Saved period view offline
- **WHEN** a view with the query `deadline = next week` is saved on one device and another device opens it while offline a week later
- **THEN** the second device lists tasks whose deadline falls in the week after its current week, from local data

### Requirement: Priority, state and search terms
`p1` to `p4` SHALL match the task priority. `completed` SHALL include completed tasks and `open` only open ones; a query without either, and without a `completed` date term, SHALL match open tasks only. `subtask` SHALL match tasks that have a parent. `search: text` SHALL match tasks whose title or description contains the text ignoring case, with quotes allowed for several words. Deleted tasks SHALL never match any query.

#### Scenario: Default to open tasks
- **WHEN** the user enters `p1`
- **THEN** only open priority-1 tasks are listed, and `p1 & completed` lists only completed ones

#### Scenario: Text search
- **WHEN** the user enters `search: "oat milk"`
- **THEN** tasks whose title or description contains "oat milk" in any letter case are listed

#### Scenario: A completion date term includes completed tasks
- **WHEN** the user enters `#Work & completed >= this week`
- **THEN** the tasks of "Work" completed this week are listed, although the query has no `completed` or `open` keyword

### Requirement: Habit terms
`habit` SHALL match tasks flagged as habits (OpenSpec `habits`). A skipped occurrence record of a habit SHALL match neither `completed` nor `open`, and so no query at all.

#### Scenario: Habits
- **WHEN** the user enters `habit & due <= today`
- **THEN** the open habits due today or overdue are listed, evaluated on the device like every query

#### Scenario: Skipped records never match
- **WHEN** a habit was skipped yesterday and the user enters `completed`
- **THEN** yesterday's skipped record is not listed, while a day the habit was done is

### Requirement: Recurring term
`recurring` SHALL match tasks that have a repeat rule, habits and rules that repeat after completion included. An occurrence record of a series has no rule of its own and SHALL NOT match. Like every keyword it combines with the other terms, and the server and the device SHALL evaluate it alike.

#### Scenario: Every repeating task in one view
- **WHEN** the user saves `recurring & open` as a view
- **THEN** the view lists every open task with a repeat rule across projects, habits included, and no plain task

#### Scenario: Combined with a project
- **WHEN** the user enters `recurring & #Home`
- **THEN** only the repeating tasks of "Home" are listed

### Requirement: Client-side live evaluation
Queries SHALL be evaluated on the device from local data and SHALL never require a network request. Results SHALL update live as local or synced changes arrive. Evaluation of a query over a few thousand tasks SHALL complete fast enough to keep typing responsive, and the client SHALL debounce evaluation while the user types.

#### Scenario: Works offline
- **WHEN** the device is offline and the user enters `overdue & #Home`
- **THEN** the matching tasks are listed from local data with no error

#### Scenario: Results follow sync
- **WHEN** a query is displayed and another device completes one of the listed tasks, then this device syncs
- **THEN** the task leaves the results without a reload

### Requirement: Errors and warnings
A syntax error SHALL be reported under the input with the character position and what was expected, and SHALL leave the previous results visible. A label or project name that matches nothing SHALL produce a warning naming it, and that term SHALL evaluate to no match instead of failing the query. An empty query SHALL show the usage hint and no results.

#### Scenario: Syntax error
- **WHEN** the user enters `@errand &`
- **THEN** the message reads `Expected a term after "&" at position 9` and the list below is unchanged

#### Scenario: Unmatched parenthesis
- **WHEN** the user enters `(p1 | p2`
- **THEN** the message reads `Missing ")" at end of query`

#### Scenario: Unknown name warns
- **WHEN** the user enters `@errands | p1` and no label is named "errands"
- **THEN** a warning reads `No label named "errands"` and the priority-1 tasks are still listed

### Requirement: Filter view
The client SHALL provide a Filter view, called "New view" in the interface (OpenSpec `custom-views` "Saved filters and boards in the user interface"), opened with `g f`, from the sidebar's More group and from the Views overview's "New view" action, at `/views/new`. It SHALL use the page header (title "Views › New view", actions Save as view and Help), the toolbar of `custom-views` "Toolbar filter chips", a filter panel holding the visual builder and the query input, the error or warning line, and live results (every open task while the query is empty) grouped and ordered as a saved view (by project and due date unless the display panel says otherwise) with the standard task rows and keyboard navigation.

The filter panel SHALL open in place under the toolbar, so the results stay in view. Its header reads "Filter" with the number of matching tasks; above the query input it SHALL offer a visual builder of the same query:
- **Conditions:** each term is a chip that reads in words (for example "Label is errand", "Due on or before tomorrow", "Priority is P1", "No project").
- **Groups:** a group is a visible block headed "All of these" (`&`) or "Any of these" (`|`) with actions to add a condition and to add a group, nested at most three levels deep. "Not" can be set on any condition or group.
- **Editing:** adding or changing a condition SHALL pick what it filters on, then its value, using the app's pickers (labels and projects through the Combobox).
- **Count:** the panel SHALL show how many tasks the query matches, updated live.

The query input is the panel's formula line, under the builder, with "Edit as text" to focus it; it SHALL stay the stored form. A change in the builder SHALL rewrite the input with the fewest parentheses the grammar needs. A change in the input that parses SHALL update the builder. A query the builder cannot show (a double negation, or groups nested deeper than three levels) SHALL stay editable in the input, with a notice in place of the builder. The toolbar's filter button SHALL show or hide the filter panel; the choice is kept per device and per screen, open by default on the New view page. While the panel is hidden, `Esc` from the results and the empty view's "Clear the filter" open it again with focus in the query input.

Inside a group, the arrow keys SHALL move between conditions and Delete or Backspace SHALL remove the focused one. Every control SHALL be reachable by keyboard. At 360 px the conditions stack and every target is at least 44 by 44 px.

The builder only reads and writes the query text. It works offline like the rest of the view, and a saved query keeps converging as one field of the view.

#### Scenario: Open and run a query
- **WHEN** the user presses `g f`, types `@work & due <= tomorrow & p1` and presses Enter
- **THEN** the matching tasks are grouped by project and the first result is selected

#### Scenario: Nothing printed under an empty query
- **WHEN** the user opens New view with no query
- **THEN** the builder shows its Condition and Group actions with no sentence about matching every task, no syntax reference is drawn under the filter panel (the syntax is in Help), and every open task is listed under the panel, or the one-sentence empty view when there is none

#### Scenario: Hint folds away
- **WHEN** the user has typed a query that returns results
- **THEN** the results start directly below the filter panel, as they did with no hint before them

#### Scenario: Build a query without typing
- **WHEN** the user adds a condition "Label is work", then a condition "Due on or before tomorrow", then a group "Any of these" with "Priority is P1" and "Priority is P2"
- **THEN** the input reads `@work & due <= tomorrow & (p1 | p2)`, and the count and the results show the tasks that match it

#### Scenario: Typing updates the builder
- **WHEN** the user types `(@errand | @call) & !p4` into the input
- **THEN** the builder shows "All of these" containing an "Any of these" group with "Label is errand" and "Label is call", and the condition "No priority" marked Not

#### Scenario: Not on a group
- **WHEN** the user sets Not on a group holding "Label is waiting" and "Someday"
- **THEN** the input reads `!(@waiting | someday)` within the surrounding query

#### Scenario: Remove with the keyboard
- **WHEN** focus is on the chip "Priority is P1" and the user presses Delete
- **THEN** the chip is removed, focus moves to the next chip in the group, and the input drops `p1` along with its connective

#### Scenario: A query the builder cannot show
- **WHEN** the user types `!!p1`
- **THEN** the input keeps the query and its results, and the builder is replaced by a notice that this query can only be edited as text

#### Scenario: Builder folded away
- **WHEN** the user hides the filter panel with the filter button and reloads the app on the same device
- **THEN** the New view page opens with the panel hidden and the conditions still shown as chips, while another device still shows the panel

#### Scenario: Phone width
- **WHEN** the Filter view is shown at 360 px with a group of three conditions
- **THEN** the conditions stack in one column, nothing overflows the screen, and every chip and button is at least 44 by 44 px

### Requirement: Filter query history and input focus
The Filter view SHALL keep a per-device history of the last 20 distinct queries, available with Up/Down in the input. Pressing Enter in the input moves focus to the first result; Escape returns to the input.

#### Scenario: History is local
- **WHEN** the user reloads the app on the same device and presses Up in the empty filter input
- **THEN** the previous query is recalled, and another device shows no history from this one

#### Scenario: Escape returns to the input
- **WHEN** the first result is selected after pressing Enter in the query input and the user presses Escape
- **THEN** focus returns to the query input and the query text is kept

### Requirement: Deadline terms
`deadline` SHALL accept the same comparisons and date expressions as `due` (`<`, `<=`, `=`, `>=`, `>`, `before`, `after` against `today`, `tomorrow`, `yesterday`, a weekday name, an ISO date, `N days` or `N days ago`), compared on the viewer's local calendar date. A task without a deadline SHALL never match a `deadline` comparison. `no deadline` SHALL be a keyword matching tasks without one. Evaluation SHALL stay on the device, from local data, with no network request.

#### Scenario: Deadlines in the next three days
- **WHEN** today is 2026-10-14 and the user enters `deadline <= 3 days`
- **THEN** open tasks with a deadline on or before 2026-10-17 are listed, including ones whose deadline has passed, and tasks without a deadline are not

#### Scenario: No deadline
- **WHEN** the user enters `#Work & no deadline`
- **THEN** open tasks of "Work" without a deadline are listed

#### Scenario: Deadline but no plan
- **WHEN** the user enters `deadline >= today & no date`
- **THEN** open tasks with a deadline today or later that have no due date are listed

#### Scenario: Saved view syncs and evaluates offline
- **WHEN** a view with the query `deadline <= 7 days` is saved on one device and another device opens it while offline
- **THEN** the second device lists its matching tasks from local data and shows a live count in the sidebar

### Requirement: Start, Someday and evening terms
`someday` SHALL match parked tasks, `deferred` tasks whose start date is after the viewer's local date, and `evening` tasks with the evening flag. `start` SHALL accept the comparisons and date expressions of `due` on the viewer's local calendar date; a task without a start date SHALL never match it. `no start` SHALL match a null start. Queries SHALL keep matching parked and deferred tasks unless a term excludes them, evaluated on the device from local data.

#### Scenario: Waiting-for list without parked tasks
- **WHEN** the user enters `@waiting & !someday`
- **THEN** open tasks labelled "waiting" that are not parked are listed, including deferred ones

#### Scenario: Starting this week
- **WHEN** today is 2026-10-14 and the user enters `deferred & start <= 6 days`
- **THEN** open tasks with a start date from 2026-10-15 to 2026-10-20 are listed, and parked tasks are not

#### Scenario: Evening tasks in a project
- **WHEN** the user enters `#Home & evening`
- **THEN** open tasks of "Home" with the evening flag are listed, whatever their date

#### Scenario: Saved view offline
- **WHEN** a view with the query `someday & #Ideas` is opened on a device that is offline
- **THEN** the parked tasks of "Ideas" are listed from local data and the sidebar shows their count

### Requirement: Dependency terms
`blocked` SHALL match tasks that have at least one open blocker (OpenSpec `task-dependencies`) and `unblocked` SHALL match tasks that have none, both evaluated from local data with the same open-only default as every other term. Both SHALL be keywords in the published grammar.

#### Scenario: Waiting-for list offline
- **WHEN** the device is offline and the user enters `blocked`
- **THEN** every open task with an open blocker is listed, and tasks whose blockers are all completed are not

#### Scenario: What can be done today
- **WHEN** the user enters `unblocked & today`
- **THEN** only today's open tasks without an open blocker are listed

#### Scenario: Blocker completed on another device
- **WHEN** `unblocked` is displayed, another device completes a task's last open blocker, and this device syncs
- **THEN** the task appears in the results without a reload

### Requirement: Completion date terms
`completed` followed by a comparison and a date expression SHALL compare the viewer's local calendar day of the task's completion time, with the same expressions and range rules as the other date terms; without a comparison `completed` SHALL remain the state keyword. An open task SHALL never match it; completed occurrences of recurring tasks SHALL match. Evaluation SHALL stay on the device from local data and follow synced completions and reopenings.

#### Scenario: What I did last week
- **WHEN** the first day of the week is Monday, today is 2026-10-16 and the user enters `completed = last week`
- **THEN** tasks completed from Monday 2026-10-05 00:00 to Sunday 2026-10-11 23:59 in the viewer's zone are listed, and open tasks are not

#### Scenario: Last seven days
- **WHEN** the user enters `completed >= 7 days ago & #Home`
- **THEN** tasks of "Home" completed on any of the last seven days or today are listed

#### Scenario: Reopened on another device
- **WHEN** `completed >= this month` is displayed and another device reopens one of the listed tasks, then this device syncs
- **THEN** the task leaves the results without a reload

#### Scenario: Missing comparison value
- **WHEN** the user enters `completed after`
- **THEN** the message reads `Expected a date after "after" at position 11`

### Requirement: Origin terms
`origin` SHALL match tasks that have an origin, `no origin` tasks that have none, and `origin: value` (quotes allowed) tasks whose origin `provider` equals the value ignoring case, or, for an origin without a provider, whose `kind` does. All three SHALL be keywords in the published grammar, accepted by the server's validation of saved views and evaluated on the device from local data with the same open-only default as every other term; `origin` SHALL be a reserved word.

#### Scenario: Everything from one tracker
- **WHEN** the user enters `origin: github & open`
- **THEN** the open tasks whose origin provider is `github` are listed, and a task captured from a page without a recognised provider is not

#### Scenario: Captured pages and mails
- **WHEN** the user enters `origin: url | origin: email`
- **THEN** tasks captured from pages without a recognised provider and tasks created from email are listed

#### Scenario: Nothing imported
- **WHEN** the user enters `no origin & #Work`
- **THEN** the open tasks of "Work" without an origin are listed, and saving the query as a view is accepted by the server

#### Scenario: Offline and encrypted
- **WHEN** the device is offline, the account is end-to-end encrypted and unlocked, and the user enters `origin`
- **THEN** every open task with an origin is listed from the decrypted local copy, with no request

#### Scenario: Reserved word
- **WHEN** a project defines a custom field named "origin" and the user enters `origin`
- **THEN** the term is the origin keyword, and the field is reachable only through its quoted name

### Requirement: Tracked time terms
`tracked` SHALL be a keyword matching tasks with at least one minute of live tracked time (every member's entries, a running entry to now, every entry of the task as in v1.0.0, a repeating task's earlier occurrences included). `tracked cmp duration` SHALL compare the task's tracked minutes with a duration (`30m`, `45min`, `1h`, `1h30`, `1.5h` or a bare number of minutes) using `<`, `<=`, `=`, `>=`, `>`. `tracked occurrence` and `tracked occurrence cmp duration` SHALL do the same with a repeating task's current occurrence only, as time-tracking "Tracked time of a repeating task" defines, and the same minutes as `tracked` for a task that does not repeat. `tracked` SHALL be a reserved word; `occurrence` SHALL be read as part of the term only right after `tracked`. Evaluation SHALL stay on the device from local entries and follow synced ones, and the server's evaluator (routine Find tasks steps, saved views it checks) SHALL give the same results.

#### Scenario: Any tracked time
- **WHEN** the user enters `tracked & #Work`
- **THEN** the open tasks of "Work" with at least one entry are listed, and `!tracked & #Work` lists the rest

#### Scenario: Over an hour
- **WHEN** a task has entries of 40 and 30 minutes and the user enters `tracked > 1h`
- **THEN** the task is listed, and it is not listed for `tracked <= 1h`

#### Scenario: Repeating task keeps its total
- **WHEN** a repeating task had 70 minutes tracked before its last completion and 10 minutes since, and the user enters `tracked > 1h`
- **THEN** the task is listed, as on 1.0.0

#### Scenario: Repeating task's current occurrence
- **WHEN** the same task and the user enters `tracked occurrence > 1h`
- **THEN** the task is not listed, and it is listed for `tracked occurrence >= 10m`

#### Scenario: Builder
- **WHEN** the user adds a tracked time condition in the builder and turns off **All occurrences**
- **THEN** the query reads `tracked occurrence > 1h` for "more than 1h", and opening it again shows the switch off

#### Scenario: Running entry counts live
- **WHEN** the user has tracked 55 minutes on a task whose entry is still running and the saved view `tracked >= 1h` is open
- **THEN** the task appears in the view within a minute without a reload

#### Scenario: Invalid duration
- **WHEN** the user enters `tracked > soon`
- **THEN** the error reads `Expected a duration such as 30m or 1h30 after ">" at position 11` and the same query is refused by the server when saved as a view

#### Scenario: Reserved word
- **WHEN** a project defines a field named "tracked" and the user enters `tracked > 10`
- **THEN** the term compares tracked time, and the field is reachable only as `"tracked" > 10`

#### Scenario: Offline and shared examples
- **WHEN** the device is offline and the user enters `tracked > 1h & due <= today`
- **THEN** the matching tasks are listed from local data, and every worked example of the documented grammar parses and evaluates identically on the device and on the server

### Requirement: Workspace terms
The grammar SHALL accept `workspace: name`, with the name bare or quoted and the prefix in any case, matching tasks of the workspace of that name, ignoring case, among the workspaces cached on the device. A task's workspace SHALL be decided by the workspace rules: its project's workspace, else its parent task's, else its own `workspace_id`, an absent, null or unknown value meaning the default workspace. A query containing a `workspace:` term SHALL be evaluated over the tasks, projects and labels of every workspace, and a query without one over the current workspace only, in the Filter view, in saved views and in their sidebar counts. An unknown workspace name SHALL warn and match nothing. A missing name SHALL be a syntax error. The Go parser that validates saved views SHALL accept and reject the same queries with the same messages, pinned by the shared examples. The filter builder SHALL offer a Workspace condition, choosing among the cached workspaces, reading "Workspace is Home", when the account has more than one workspace or the condition being edited is one. Evaluation SHALL work offline from the local data, and results SHALL follow a task moved to another workspace on any device after sync.

#### Scenario: Everything due this week at home and at work
- **WHEN** the user is in "Personal" and runs `(workspace: Home | workspace: Work) & due = this week`
- **THEN** the results list the tasks due this week of both workspaces, and none of Personal's

#### Scenario: Quoted name
- **WHEN** the user runs `workspace:"Side projects" & p1`
- **THEN** the results are the priority-1 tasks of the workspace named "Side projects"

#### Scenario: Inbox task of a workspace
- **WHEN** a task without a project carries the `workspace_id` of "Home" and the user runs `workspace: home & no project`
- **THEN** that task is listed

#### Scenario: Without the term
- **WHEN** the user is in "Work" and runs `due <= today`
- **THEN** only Work's tasks are listed, as before this change

#### Scenario: Unknown workspace
- **WHEN** the user runs `workspace: Garage` and no cached workspace has that name
- **THEN** the view lists nothing and shows the warning "No workspace named "Garage""

#### Scenario: Missing name
- **WHEN** the user types `workspace: & p1`
- **THEN** the Filter view shows `Expected a workspace name after "workspace:" at position 1`, and saving a view with that query through the API answers 400 with the same message

#### Scenario: Saved view counts follow
- **WHEN** a saved filter `workspace: Home & today` is pinned in the sidebar of "Personal" and a task of Home becomes due today on another device
- **THEN** after sync the view's count in Personal's sidebar goes up by one

#### Scenario: Build it without typing
- **WHEN** the user opens + Condition in the filter builder, chooses Workspace and picks Home
- **THEN** the formula reads `workspace: Home` and the chip reads "Workspace is Home"

#### Scenario: Offline
- **WHEN** the device is offline and the user runs `workspace: Work & @errand`
- **THEN** the results come from the local data: Work's tasks carrying a label named errand

### Requirement: Query limits
A query SHALL be at most 4,096 characters, counted as Unicode code points, and SHALL nest at most 64 levels, where each `(` and each `!` opens one level and sibling groups do not add up. The app and the server SHALL refuse a longer or deeper query with a syntax error, `Query is too long: N characters, at most 4096` or `Too deeply nested at position P; use at most 64 levels of "(" and "!"`, shown and handled like any other syntax error. The app SHALL apply the limits offline, without the server; the limits change no op or stored value, so convergence is unaffected. The server SHALL check the limits before parsing deeper, so no query can exhaust its stack, and `POST` and `PATCH /api/v1/views` SHALL answer a query over a limit with 400 `invalid_input` and the message, writing nothing.

#### Scenario: Too deep in the Filter view
- **WHEN** the user enters a query that opens 65 `(` before its first term
- **THEN** the message reads `Too deeply nested at position 65; use at most 64 levels of "(" and "!"` and the list below is unchanged

#### Scenario: At the limit
- **WHEN** the user enters `p1` inside 64 levels of parentheses with "Completed tasks: Show" on
- **THEN** the open and completed priority-1 tasks are listed

#### Scenario: An oversized query through the API
- **WHEN** a signed-in client posts a view whose query is three million `(` to `/api/v1/views`
- **THEN** the server answers 400 `invalid_input` with `view.query: Query is too long: 3000000 characters, at most 4096`, writes no view, and keeps serving requests

#### Scenario: Unauthenticated
- **WHEN** a client without a session or token posts a view to `/api/v1/views`
- **THEN** the server answers 401 and does not parse the query

### Requirement: New view keeps its draft
The New view page SHALL keep its draft on the device, per workspace: the query and the display options (grouping, sort, layout, completed matches, hidden properties, row layout). The draft SHALL be restored when the page is opened again, after navigating elsewhere and after a reload.

The draft SHALL be stored only in the device's local data, like the query history:
- never synced, sent to the server or exported;
- cleared on sign-out.

Rules for the draft:
- Saving it as a view SHALL clear it.
- A `?q=` query in the address SHALL replace the draft's query, and the replaced query goes into the history.
- A "Clear" action in the filter panel's header SHALL empty the query, reset the display options to the defaults and clear the draft, with Undo while its toast is shown.
- An empty query with default options stores nothing.

#### Scenario: Check something and come back
- **WHEN** the user builds `@work & due <= tomorrow`, switches the layout to board, opens Today, then presses `g f`
- **THEN** the New view page shows the same query, the board layout and the same results

#### Scenario: Survives a reload
- **WHEN** the user reloads the app on the same device with a draft on the New view page
- **THEN** the draft is restored, and another device's New view page is empty

#### Scenario: Saving clears it
- **WHEN** the user saves the draft as "Work tomorrow" and opens New view again
- **THEN** the query is empty and every open task is listed, and Up in the query input recalls the saved query from the history

#### Scenario: Clear and undo
- **WHEN** the user chooses "Clear" in the filter panel's header
- **THEN** the query is empty, the options are the defaults, a toast offers Undo, and Undo brings the draft back

#### Scenario: Per workspace
- **WHEN** the user has a draft in "Work" and switches to "Personal" and opens New view
- **THEN** Personal's New view page has its own draft or none, and switching back to Work restores Work's draft

#### Scenario: Address wins
- **WHEN** a draft exists and the user opens a link to `/views/new?q=p1`
- **THEN** the page shows `p1`, and Up in the input recalls the previous draft's query

#### Scenario: Not in the export
- **WHEN** the user exports their data while a draft exists
- **THEN** the export holds no trace of the draft

### Requirement: Availability term
`available` SHALL match tasks that are available (project-flow "Available tasks"): open, not blocked by an open task, not waiting in sequence, and neither in Someday nor deferred to a later start; `!available` SHALL therefore match the other open tasks. It SHALL be a keyword of the published grammar, accepted by the server's query validation for saved views, evaluated on the device from local data with the same open-only default as every other term, and SHALL follow completions synced from other devices without a reload. `blocked` and `unblocked` SHALL keep matching explicit dependencies only.

#### Scenario: What can be done now
- **WHEN** the user enters `available & @phone`
- **THEN** only open tasks with the label "@phone" that are available are listed, and the later steps of sequential projects are not

#### Scenario: Waiting step is not blocked
- **WHEN** a task waits in sequence and has no `blocked_by`
- **THEN** it matches `!available` and `unblocked`, and does not match `blocked`

#### Scenario: Offline saved view
- **WHEN** a saved view `available & today` is opened offline and the user completes the current step of a sequential project whose next step is due today
- **THEN** the next step appears in the view at once

### Requirement: Part of the day terms
`morning` SHALL match tasks whose stored part is Morning and `afternoon` tasks whose stored part is Afternoon (OpenSpec `day-parts`), whatever their date; a part placed only by the due time in Today SHALL not match. `evening` SHALL keep matching the evening flag. The Go filter parser SHALL accept both keywords when it validates a saved view.

#### Scenario: Morning tasks at home
- **WHEN** the user enters `#Home & morning`
- **THEN** open tasks of "Home" set to Morning are listed, and a Home task due at 09:00 without a part is not

#### Scenario: Saved through the API
- **WHEN** a client saves a view with the query `today & afternoon`
- **THEN** the server accepts it as valid

### Requirement: Energy terms
`energy` SHALL match tasks that have an energy (OpenSpec `task-energy`), `no energy` tasks that have none, and `energy: value` (quotes allowed, case ignored) tasks whose energy equals `deep`, `medium`, `low` or `minimal`, the last whatever name the person gave it. Any other value SHALL be an error naming the four valid values. All three SHALL be keywords in the published grammar, accepted by the server's validation of saved views, and evaluated on the device from local data with the same open-only default as every other term, offline included; `energy` SHALL be a reserved word. A value a client does not know SHALL match `no energy`.

#### Scenario: End of the day list
- **WHEN** the user enters `energy: low & unblocked & today`
- **THEN** today's open, unblocked tasks with Low energy are listed

#### Scenario: Unknown value
- **WHEN** the user enters `energy: high`
- **THEN** the query is not run and the error says the energy must be deep, medium, low or minimal

#### Scenario: Saved and offline
- **WHEN** the user saves `energy: deep & #Work` as a view and later opens it on an offline device
- **THEN** the server accepts the view, and the device lists the open Deep tasks of "Work" from local data

#### Scenario: Reserved word
- **WHEN** a project defines a custom field named "Energy" and the user enters `energy`
- **THEN** the term is the energy keyword, and the field is reachable only through its quoted name

#### Scenario: Works with the switch off
- **WHEN** the Energy levels switch is off and the user enters `no energy`
- **THEN** open tasks without an energy are listed

#### Scenario: A sick day
- **WHEN** the user named the level below Low "Plague" and enters `energy: minimal`
- **THEN** the open tasks in that level are listed, and the condition reads with the name "Plague" in the builder

### Requirement: Query filter on the calendar and Upcoming
The Calendar (Day, Week, Month and Plan together) and Upcoming SHALL each offer a filter by query in the published grammar, with label checkboxes that add and remove `@label` terms in the query, from Filter… in the Calendar's overflow menu and from Upcoming's Filter action. An active filter SHALL be one chip with its words and a clear control in the header's lead line, adding no row of chrome. The filter SHALL narrow the tasks drawn and listed and the deadline markers shown, SHALL leave calendar events, frames and the planning list unaffected, and SHALL leave the day's capacity counting every task, its tooltip saying how many are hidden by the filter. An invalid query SHALL keep the last valid filter active and show the parser's error. Each filter SHALL be remembered per device across reloads, never synced, and evaluated on the device from local data, offline and on unlocked encrypted accounts.

#### Scenario: Only work in the week
- **WHEN** the user opens Filter… in the Week and enters `##Work`
- **THEN** only tasks of "Work" and its sub-projects are drawn, a chip reading "Project is Work or a sub-project" (the condition words of saved views' toolbar) shows in the header, and meetings are still drawn

#### Scenario: Label checkboxes
- **WHEN** the user ticks the labels "errand" and "call" in Upcoming's filter
- **THEN** the query reads `@errand | @call` and Upcoming lists only tasks carrying either label

#### Scenario: Capacity unchanged
- **WHEN** a filter hides two tasks estimated at 1 hour each on Tuesday
- **THEN** Tuesday's capacity still counts them and its tooltip says "2 tasks hidden by the filter"

#### Scenario: Invalid query
- **WHEN** the user changes an active filter to `p1 &`
- **THEN** the error is shown in the popover and the previous filter stays active

#### Scenario: Remembered offline
- **WHEN** the device is offline, the Calendar's filter is active and the page is reloaded
- **THEN** the same filter is active in Day, Week, Month and Plan, and other devices are unaffected

### Requirement: Notes terms
`notes` SHALL match tasks whose note is not empty, `no notes` tasks whose note is empty, and `notes: text` (quotes allowed, case ignored) tasks whose note contains the text. `notes:` without text SHALL be an error. All three SHALL be keywords in the published grammar, accepted by the server's validation of saved views, and evaluated on the device from local data, over the decrypted note on an encrypted account, with the same open-only default as every other term, offline included; `notes` SHALL be a reserved word. The terms SHALL match tasks only, never standalone notes. The TypeScript and Go parsers SHALL share their test queries.

#### Scenario: Tasks with notes in a project
- **WHEN** the user enters `notes & #Renovation`
- **THEN** the open tasks of "Renovation" that have a note are listed

#### Scenario: Text in the note
- **WHEN** the user enters `notes: "permit office"`
- **THEN** open tasks whose note contains "permit office" in any letter case are listed, and a task with those words only in its title is not

#### Scenario: Missing text
- **WHEN** the user enters `notes:`
- **THEN** the query is not run and the error asks for text after `notes:`

#### Scenario: Saved and offline
- **WHEN** the user saves `no notes & p1` as a view and opens it later on an offline device
- **THEN** the server accepts the view, and the device lists the open priority-1 tasks without a note from local data

#### Scenario: Reserved word
- **WHEN** a project defines a custom field named "Notes" and the user enters `notes`
- **THEN** the term is the notes keyword, and the field is reachable only through its quoted name

### Requirement: Evaluation on the server for routines
The server SHALL evaluate a filter query, or a saved view's query, for a routine's Find tasks step with the same results as the device for the same data, time zone and day start, pinned by evaluation vectors shared by the Go and TypeScript evaluators. Terms that read user-written text (search words, `notes: text`) SHALL make the step a content step, which the server does not run for an encrypted account. An invalid query SHALL fail the step with the parser's error. Find tasks SHALL apply the rule of open, completed and deleted tasks to the query: open tasks only unless the query names `completed` or `open` or compares the completion date, deleted tasks never.

#### Scenario: Same answer on both sides
- **WHEN** the shared evaluation vectors are run by the Go and the TypeScript evaluators
- **THEN** every query lists the same tasks on both sides

#### Scenario: Saved view
- **WHEN** a routine's Find tasks step uses the saved view "Errands" whose query is `#Errands & !assigned`
- **THEN** the step's output is the open tasks the view lists on the device

#### Scenario: Query invalid after an edit
- **WHEN** the saved view's query was changed to `due before:` and the routine runs
- **THEN** the run fails at Find tasks with the parser's error and nothing is written

#### Scenario: Completed tasks
- **WHEN** a routine's Find tasks step uses the query `completed = last week` and the user completed four tasks last week, one of them since deleted
- **THEN** the step's output is the three live completed tasks, the same list the device shows for the query

### Requirement: Time sector terms
The query grammar SHALL accept these terms:
- `sector`: tasks with a time sector;
- `no sector`: tasks without one;
- `carried`: tasks whose sector is carried over (OpenSpec `time-sectors`);
- `sector: <name>`, where the name is `this week`, `next week`, `this month`, `next month`, `this quarter` or `next quarter` (resolved on the viewer's local date and week start) or an absolute period such as `2026-W44`, `2026-11` or `2026-Q4`, matching that sector exactly.

The terms SHALL be evaluated on the device from local data with the open-only default, combine with every other term, and be keywords in the published grammar. The server's filter parser SHALL accept them when it validates a saved view, and refuse an invalid period with an error that names it.

#### Scenario: This week's work in one project
- **WHEN** the user enters `#Work & sector: this week`
- **THEN** open tasks of "Work" whose sector is the viewer's current week are listed

#### Scenario: Carried over
- **WHEN** the user enters `carried | sector: this week`
- **THEN** open tasks of this week and those carried over from earlier periods are listed

#### Scenario: Invalid period
- **WHEN** the user enters `sector: 2026-W60`
- **THEN** the query shows an error naming `2026-W60` and lists nothing, and saving it as a view over REST is refused with `400 invalid_input`

#### Scenario: Saved view offline across a week boundary
- **WHEN** a view `sector: this week` is open offline and the local date moves into the next week
- **THEN** the view lists the new week's tasks from local data without a reload

### Requirement: Assignee terms
The grammar SHALL accept `assigned` (the task has an assignee), `unassigned` and `!assigned` (it has none), `assigned: me` (the assignee is the viewer) and `assigned: name` (quotes allowed; the assignee's name or email equals the name, ignoring case). `assigned:` with nothing after it SHALL be a syntax error. `assigned` SHALL be a reserved word, so a custom field of that name is reachable only through its quoted name. Two members with the same name SHALL both match. A name no member has SHALL match no task and the device SHALL warn, as it does for an unknown label; the server SHALL still accept the query as a saved view. The terms SHALL be keywords of the published grammar, accepted by the server when it validates a saved view, and evaluated on the device from the local task and the local membership cache, with the same open-only default as every other term, offline included. They match an assignee, not the task's text, so they SHALL NOT make a routine's Find tasks step a content step, and the server SHALL run them for an encrypted account. The TypeScript and Go parsers SHALL share their test queries, and the two evaluators SHALL list the same tasks for them.

#### Scenario: Anyone assigned
- **WHEN** the user enters `assigned & #Home`
- **THEN** the open tasks of "Home" that have an assignee are listed, and `unassigned & #Home` and `!assigned & #Home` list the open tasks of "Home" with none

#### Scenario: Mine or nobody
- **WHEN** the user enters `today & (assigned: me | unassigned)`
- **THEN** today's open tasks assigned to the viewer, and today's open tasks with no assignee, are listed, and a task assigned to someone else is not

#### Scenario: By name
- **WHEN** two members are named Sam and the user enters `assigned: sam`
- **THEN** open tasks assigned to either Sam are listed, and `assigned: "Sam"` lists the same tasks

#### Scenario: Unknown name
- **WHEN** no member is named Rowan and the user enters `assigned: Rowan`
- **THEN** no task is listed and the device warns that no member has that name

#### Scenario: Missing value
- **WHEN** the user enters `assigned:`
- **THEN** the query is not run, the error names the missing name, and the server refuses the query when it is saved as a view

#### Scenario: Reserved word
- **WHEN** a project defines a custom field named "assigned" and the user enters `assigned`
- **THEN** the term is the assignee keyword, and the field is reachable only through its quoted name

#### Scenario: Saved view offline
- **WHEN** the user saves `assigned: me | unassigned` as a view and opens it later on an offline device
- **THEN** the server accepts the view, and the device lists the matching open tasks from local data

#### Scenario: Both evaluators
- **WHEN** the shared assignee queries are run by the Go and the TypeScript evaluators
- **THEN** every query lists the same tasks on both sides

#### Scenario: Condition builder
- **WHEN** the user adds an Assignee condition and chooses Me
- **THEN** the query gains `assigned: me`, and choosing Unassigned gains `unassigned`

### Requirement: Section terms
The grammar SHALL accept `section: name` (quotes allowed; the task is in a live section of its own project whose name equals the name, ignoring case, in any project) and `no section` (the task is in no such section: it has none, or its section is deleted or belongs to another project). `section:` with nothing after it SHALL be a syntax error. `section` SHALL be a reserved word, so a custom field of that name is reachable only through its quoted name. Sections of different projects with the same name SHALL all match. A name no live section has SHALL match no task and the device SHALL warn, as it does for an unknown label; the server SHALL still accept the query as a saved view. The terms SHALL be accepted by the server when it validates a saved view and evaluated on the device from local data with the same open-only default as every other term, offline included. They match a section, not the task's text, so they SHALL NOT make a routine's Find tasks step a content step. The TypeScript and Go parsers SHALL share their test queries, and the two evaluators SHALL list the same tasks for them.

#### Scenario: Several sections
- **WHEN** the user enters `section: Review | section: Backlog`
- **THEN** the open tasks in a section named "Review" or "Backlog", in any project, are listed

#### Scenario: Same name in two projects
- **WHEN** two projects each have a section named "Review" and the user enters `section: review`
- **THEN** open tasks in either section are listed

#### Scenario: Not in a section
- **WHEN** the user enters `section: Backlog | no section`
- **THEN** open tasks in a "Backlog" section and open tasks in no section are listed, and a task whose section was deleted or belongs to another project counts as in none

#### Scenario: Unknown name
- **WHEN** no live section is named Nowhere and the user enters `section: Nowhere`
- **THEN** no task is listed and the device warns that no section has that name

#### Scenario: Missing value
- **WHEN** the user enters `section:`
- **THEN** the query is not run, the error names the missing name, and the server refuses the query when it is saved as a view

#### Scenario: Both evaluators
- **WHEN** the shared section queries are run by the Go and the TypeScript evaluators
- **THEN** every query lists the same tasks on both sides

#### Scenario: Condition builder
- **WHEN** the user adds a Section condition and picks "Review" from the list
- **THEN** the query gains `section: Review`, and the condition shows as "Section is Review"

### Requirement: Query filter on a project
A project's page SHALL offer the query filter of Upcoming, in the published grammar, in its List, Board and Timeline layouts (its Calendar layout keeps the Calendar's filter): Custom… in the page's Filter menu (and the phone's overflow), the label checkboxes, and an active filter as one chip with its words and a clear control in the header, adding no row of chrome. Each project SHALL have its own filter. It SHALL narrow the project's tasks before its sections and board columns are built, so columns and sections stay with fewer cards; a query without `completed` matches open tasks only, as everywhere. Every valid edit SHALL apply when typing pauses (about 150 ms), and Enter or leaving the editor SHALL apply it at once; an invalid query SHALL keep the last valid filter active and show the parser's error. Each filter SHALL be remembered per device across reloads, never synced, and evaluated on the device from local data, offline and on unlocked encrypted accounts.

#### Scenario: Narrow a board as you type
- **WHEN** the user opens Custom… on the board of "Kitchen" and types `search: tile`
- **THEN** each column shows only the cards whose title or description contains "tile", and every column stays on the board

#### Scenario: Labels and priority
- **WHEN** the user ticks the label "errand" and adds `& p1` in the project's filter
- **THEN** the query reads `@errand & p1` and the project shows only priority 1 tasks with that label

#### Scenario: One filter per project
- **WHEN** a filter is active on "Kitchen" and the user opens "Garden"
- **THEN** "Garden" shows all its tasks, and "Kitchen" still shows its filter when opened again

#### Scenario: Remembered on this device only
- **WHEN** the device is offline, the project's filter is active and the page is reloaded
- **THEN** the same filter is active, and the project on another device of the account is unfiltered

### Requirement: Wildcard names
In a label (`@`), project (`#`, `##`) or section (`section:`) term, bare or quoted, each `*` SHALL match any run of characters, none included, ignoring case as names do; the term SHALL match every live item whose name fits, resolved every time the query runs, so an item created or renamed later is included. In those names, bare or quoted, `\*` SHALL be a literal star and `\\` a literal backslash, any other backslash being itself, and a picker that inserts a real name SHALL escape its backslashes and stars. A name that is exactly the name of a live item SHALL mean that item only, before any wildcard reading, so a query saved before wildcards keeps its meaning without a migration. `##` with a pattern SHALL add the sub-projects of every project that fits. A pattern that fits no live name SHALL match no task and the device SHALL warn, as for an unknown name; the server SHALL still accept the query. Patterns SHALL be matched without building a regular expression, in time linear in the name for each piece of the pattern. Evaluation SHALL stay on the device from local data, offline included; a query is plain text, so a saved view converges like any other. The TypeScript and Go evaluators SHALL share their wildcard queries and list the same tasks for them.

#### Scenario: Prefix picks up a new label
- **WHEN** labels "backlog-quick" and "backlog-delayed" exist, the user saves `@backlog*` as a view and later creates "Backlog-later"
- **THEN** the view lists the open tasks carrying any of the three labels

#### Scenario: Projects and their sub-projects
- **WHEN** "Work" contains "Reports", a project "Home" exists and the user enters `##W*`
- **THEN** open tasks of "Work" and of "Reports" are listed, while `#*s` lists only those of "Reports"

#### Scenario: Section pattern
- **WHEN** two projects have sections "Review" and "review" and the user enters `section: rev*`
- **THEN** the open tasks in either section are listed

#### Scenario: Literal star
- **WHEN** labels "to*do" and "to-do" exist and the user enters `@to\*do`
- **THEN** only tasks carrying "to*do" are listed, while `@T*DO` lists tasks carrying either

#### Scenario: A saved query keeps its meaning
- **WHEN** a view saved before wildcards reads `@to*do`, and labels "to*do" and "to-do" exist
- **THEN** the view lists only the tasks carrying "to*do", and lists those carrying "to-do" too only once no label is named "to*do"

#### Scenario: A backslash before a wildcard
- **WHEN** labels "C:\temp" and "C:temp" exist and the user enters `@C:\\*`
- **THEN** only tasks carrying "C:\temp" are listed

#### Scenario: No match
- **WHEN** no label name starts with "x" and the user enters `@x*`
- **THEN** no task is listed and the device warns that no label has that name

#### Scenario: Picking a name with a star
- **WHEN** the user ticks the label "to*do" in a calendar filter's label list
- **THEN** the query reads `@to\*do`, and a label named "a\b" is written `@a\\b`

#### Scenario: Both evaluators
- **WHEN** the shared wildcard queries are run by the Go and the TypeScript evaluators
- **THEN** every query lists the same tasks on both sides

### Requirement: Quick filters menu
The Filter action in the header of the Inbox, Today, Upcoming and a project SHALL open one compact panel anchored to it (a bottom sheet below 640 px) with the menu's keyboard model: the quick filters the person shows, in their order, each one checkable line with the active one checked; then "Custom…", checked while the view's query filter is on, and "Edit quick filters…"; then "Clear filter" while a quick filter or a query filter is on. Choosing a quick filter SHALL apply it, close the panel and return focus to the Filter action. "Custom…" SHALL show the view's query filter in the same panel, with a Back control: the query field focused, the parser's error, and the label checkboxes; the field SHALL follow every key while a valid query SHALL apply about 150 ms after typing pauses, without holding up the field, and a label tick, Enter or leaving the step SHALL apply it at once; the parser's error SHALL show only after about 500 ms without typing, on Enter or when the field loses focus, on one line in place of the Labels heading so nothing below it moves; Enter SHALL close the panel, and Escape SHALL go back to the items. The chip of an active query SHALL open the panel at this step. "Edit quick filters…" SHALL list every quick filter in the person's order with a checkbox that shows or hides it in the menu and Move up and Move down buttons, Alt+↑ and Alt+↓ on the row doing the same; each change SHALL apply at once. Which quick filters show and their order SHALL be one preference of the account, synced to the person's devices through the op log as one last-writer-wins value: an empty value reads as every quick filter in the default order, a quick filter missing from it follows in the default order, shown, and an unknown entry is ignored and kept, so the list can grow. It SHALL be changed offline like any other preference and converge when the device syncs. The active filter of each view stays a per-device choice.

#### Scenario: A compact menu
- **WHEN** the user opens Filter in Today's header on a 1280 px screen
- **THEN** a panel next to the button lists Quick wins, Under 30 min, Over 1 h and Unestimated on one line each, then Custom… and Edit quick filters…, and focus is on Quick wins

#### Scenario: Custom query in place
- **WHEN** the user chooses Custom… and types `p1`
- **THEN** the panel shows the query field with `p1`, the list shows only priority 1 tasks, and a chip with the query's words shows in the header; Enter closes the panel

#### Scenario: Back from Custom
- **WHEN** the query step is open and the user presses Escape
- **THEN** the panel shows the quick filters again, and a second Escape closes it with focus on the Filter action

#### Scenario: Hide and reorder
- **WHEN** the user opens Edit quick filters…, unticks Unestimated and moves Under 30 min to the top with Alt+↑
- **THEN** the menu lists Under 30 min, Quick wins and Over 1 h, and another device of the account shows the same order after it syncs

#### Scenario: Edited offline on two devices
- **WHEN** two devices each change the quick filters while offline and then sync
- **THEN** both show the order and choice of the later change

#### Scenario: Keyboard only
- **WHEN** the user focuses Filter, presses Enter, types "cu" and presses Enter
- **THEN** the query step is open with focus in the query field

### Requirement: Named queries in the Filter menu
The Filter menu of the Inbox, Today, Upcoming and a project SHALL list the person's named queries after the quick filters, each one checkable line with its name, checked while the list's query filter is that query, Custom… then not being checked. Choosing one SHALL set the list's query filter to its query, as Custom… does, and choosing it again SHALL clear the filter. "Add filter…", after Custom…, SHALL show a name field and a query field in the same panel; Save SHALL refuse an empty name or a query the parser rejects, showing the parser's error, and otherwise SHALL save the named query and apply it. "Edit quick filters…" SHALL list the named queries after the quick filters, each with Edit, which shows the same fields in place, and Remove; each change SHALL apply at once. The named queries SHALL be one preference of the account, in the person's order, synced to the person's devices through the op log as one last-writer-wins value and encrypted like a saved view's name and query on an account with end-to-end encryption; a malformed value SHALL read as none, an incomplete entry SHALL be ignored, and a client that does not know the preference SHALL be unaffected. They SHALL be added, changed and removed offline like any other preference and converge when the device syncs; the query filter each one sets stays the list's per-device choice.

#### Scenario: Save a query once
- **WHEN** the user chooses Add filter… in a project, names it "Actionable" with the query `(no date | due before tomorrow) & !subtask` and saves
- **THEN** the project lists only the matching tasks, and the Filter menu of every list lists "Actionable" after Unestimated, checked here

#### Scenario: An invalid query is not saved
- **WHEN** the user enters the query `p1 &` in Add filter… and saves
- **THEN** the query field shows the parser's error and nothing is saved

#### Scenario: Edit and remove
- **WHEN** the user opens Edit quick filters…, edits "Urgent" to "Very urgent" and removes "Unplanned"
- **THEN** the menu lists only "Very urgent" after the quick filters, and another device of the account shows the same after it syncs

#### Scenario: Added offline on two devices
- **WHEN** two devices each add a named query while offline and then sync
- **THEN** both show the list of the later change

### Requirement: Query filter on Inbox and Today
The Inbox and Today SHALL each offer the query filter of Upcoming, from Custom… in their Filter menu: the published grammar, the label checkboxes, and an active filter as one chip with its words and a clear control in the header, adding no row of chrome. Each SHALL have its own filter, combined with the duration filter. On Today it SHALL narrow Today's listed tasks and its context rows, while the closed list's slots are still filled from the whole of Today. An invalid query SHALL keep the last valid filter active and show the parser's error. Each filter SHALL be remembered per device across reloads, never synced, and evaluated on the device from local data, offline and on unlocked encrypted accounts.

#### Scenario: Errands today
- **WHEN** the user chooses Custom… in Today and ticks the label "errand"
- **THEN** Today lists only its tasks with that label, and a chip reading "Label is errand" shows in the header

#### Scenario: Own filter per list
- **WHEN** a query filter is on in Today and the user opens the Inbox
- **THEN** the Inbox shows all its tasks

#### Scenario: Remembered on this device only
- **WHEN** the device is offline, the Inbox's filter is active and the page is reloaded
- **THEN** the same filter is active, and the Inbox on another device of the account is unfiltered

### Requirement: Billable term
`billable` SHALL match tasks that are billable, by their own flag or their project's (OpenSpec `billable-tasks`), with the same open-only default as every other term; `!billable` SHALL match the others. It SHALL be a keyword in the published grammar and a reserved word, accepted by the server's validation of saved views and evaluated on the device from local data, offline included, whether or not the Billing switch is on.

#### Scenario: Invoicing list
- **WHEN** the user enters `billable & completed = this month`
- **THEN** the tasks completed this month that are billable, by flag or by project, are listed

#### Scenario: Saved and offline
- **WHEN** the user saves `billable & #Client A` as a view and opens it on an offline device
- **THEN** the server accepts the view and the device lists the open billable tasks of "Client A" from local data

### Requirement: Area term
`area` SHALL match tasks whose own project's flow is Area (project-flow "Areas"), OpenTodo's single action lists; `!area` SHALL therefore match every other task, those of the Inbox and of a sub-project with its own flow inside an area included. It SHALL be a keyword of the published grammar, accepted by the server's query validation for saved views and by the agent tools, evaluated on the device from local data with the same open-only default as every other term, and SHALL follow a project's flow changed on another device after sync without a reload. A custom field named "area" SHALL be reached only through its quoted name. The web and server evaluators SHALL agree, checked by the shared vectors.

#### Scenario: Single actions apart from projects
- **WHEN** "Home" is an area, "Move house" a parallel project, and the user saves a view `area`
- **THEN** the view lists the open tasks of "Home" and none of "Move house", and a view `!area & available` lists the available tasks of "Move house" and none of "Home"

#### Scenario: Sub-project of an area
- **WHEN** the area "Home" has the sequential sub-project "Kitchen renovation"
- **THEN** the tasks of "Kitchen renovation" match `!area`, not `area`

#### Scenario: Flow changed on another device
- **WHEN** a saved view `area` is open and another device turns "Errands" into an area
- **THEN** the open tasks of "Errands" appear in the view after sync, without a reload

### Requirement: Empty values in the condition builder
In the Filter view's builder, a condition whose field can be empty SHALL offer that as its first value, as the Assignee condition offers Unassigned. The Project, Section and Label pickers SHALL start with "No project", "No section" and "No labels". Due date, Deadline and Start date SHALL start their When list with "No due date", "No deadline" and "No start date", without a comparison. Each SHALL write the keyword the State list writes, and a query holding it SHALL open in that condition. The State list SHALL keep them. The builder SHALL work offline as before.

#### Scenario: No project from the Project condition
- **WHEN** the user adds a Project condition and picks "No project", the first entry of the project picker
- **THEN** the query gains `no project`, and editing that condition opens the Project condition with "No project" chosen

#### Scenario: No due date from the Due date condition
- **WHEN** the user adds a Due date condition and chooses "No due date" under When
- **THEN** the comparison is hidden and the query gains `no date`
