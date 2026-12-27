## MODIFIED Requirements

### Requirement: Task facts: what is set, and Add
The task page SHALL show the properties the task has in a facts column of labelled rows, in up to four groups set apart by space and without headings, each row naming its property, in this order on every width: schedule (Do, Time sector, Start, Deadline, Reminder, Repeat), details (Priority, Estimate, Energy, Assignee, Blocked by, Blocks, Location), labels, and project (project, section, parent task, origin). A row SHALL read in the list row's words, and a value too long for its row SHALL end with an ellipsis. The project row SHALL show the task's project, or Inbox for a task in the Inbox; a task outside the Inbox without a project has none (`inbox-means-unplaced`), so Project is then offered in Add. The parent task SHALL be its row and the breadcrumb, not also a line under the title. A property without a value SHALL NOT be a row: the column SHALL end with one Add menu offering, grouped the same way, every property the task has no value for and that applies, then the attach choices (files, a link) while the task may be changed (Energy only with Energy levels on, Location only with Locations on, Time sector only with time sectors on, Assignee only when the account can assign, Section only when the project has sections; never Blocks or the origin, which follow from other tasks and the task's source). Picking a property in Add SHALL show its row, in a quiet tone with the action that sets it ("Set a deadline"), with its editor open; when that editor closes without a value the row SHALL leave again and focus SHALL return to Add. Activating a row SHALL open the same editor the facet part opens (see "Facet editors are popovers"), anchored to the row, and write the same operation. The list keys that open an editor (`d`, `Shift+N`, `b`, `e`) SHALL open the task page with that row shown and its editor open. With a stored task fields layout (see `appearance-preferences` "Task fields preference"), the facts SHALL read as one group in the person's order instead of four, every Always field that applies SHALL be a row while the person may change the task, in its quiet tone with its action while unset, and a Hidden field SHALL NOT be offered in Add while a value it has still shows; the list keys still reveal a Hidden field. Add SHALL end with **Customise fields…**, which opens Settings → Appearance → Layout at Fields. For a viewer every row SHALL be text, and there SHALL be no Add menu. Below 768 px the phone task page SHALL show the facts (see `phone-ui` "What a task could have, in one Add row").

#### Scenario: A task with one date
- **WHEN** a repeating task due on 28 December, with no other property than its project, is opened on a 1280 px screen
- **THEN** the column reads Do · 28 Dec and Repeat · every month on day 28, then Add, with no heading and no row such as "Set a start", "Add a place" or "No project", and Add offers Project and Attach

#### Scenario: Add a deadline
- **WHEN** the user opens Add on that page and picks Deadline
- **THEN** a Deadline row appears with the When editor open on its Deadline segment anchored to it, and a picked date reads in the row afterwards

#### Scenario: Add closed empty
- **WHEN** the user picks Priority in Add and closes its editor without choosing one
- **THEN** the Priority row is gone and focus is on Add

#### Scenario: Deadline from the list
- **WHEN** a task is selected in Today and the user presses `d`
- **THEN** the task's page opens with a Deadline row and the When editor on its Deadline segment, the date field focused

#### Scenario: At most seven things
- **WHEN** a task with a title and a project only is opened
- **THEN** the column shows at most seven rows, every one with a value, and one Add menu

#### Scenario: Viewer
- **WHEN** a viewer of a shared project opens one of its tasks
- **THEN** the facts read as text, no row opens an editor, no unset fact is listed and there is no Add menu

#### Scenario: Fields always shown
- **WHEN** the person's layout has Start, Do, Deadline and Labels Always, in that order, every other field If set, and they open a task due today with a project on a 1280 px screen
- **THEN** the column reads Start (Set a start), Do (Today), Deadline (Set a deadline), Labels (Add labels), then the project, in one group, and Add does not offer Start, Deadline or Labels

#### Scenario: Customise from Add
- **WHEN** the person opens Add on a task page and chooses Customise fields…
- **THEN** Settings → Appearance → Layout opens with the Fields card in view

### Requirement: Task panel facets
The panel SHALL group the task's properties into four facet lines, each with a leading icon and parts separated by a middle dot: Where (project › section, the parent task, the origin, except an import's origin without a link), When (do on, repeat, deadline, start, evening, reminders, zone), How (priority, estimate, labels) and Who (assignee, blocked by, blocks). Where, When and How SHALL always be shown; Who SHALL be shown when any of its parts has a value. A part SHALL read with the words the list row uses for the same fact. With a stored task fields layout (see `appearance-preferences` "Task fields preference"), every Always field that applies SHALL be a part while the person may change the task, the faint placeholder of an unset part where it has no value, the parts of each line SHALL follow the person's order, and the lines SHALL follow the order of their first field. An import's origin without a link ("Imported from Todoist") SHALL NOT be a part of the Where line: it SHALL be shown as one quiet line at the foot of the panel's properties, after the notes, while an origin with a link keeps its part in Where.

#### Scenario: Full task reads as four lines
- **WHEN** the user opens a task due tomorrow at 09:00 that repeats every 3 months, has a deadline in 9 days, a start two days ago, two reminders, priority 2, a 2 h estimate, three labels, is assigned to the user and waits for "Collect the numbers", in "Website launch › Doing"
- **THEN** the panel shows exactly four facet lines: "Website launch › Doing"; "Tomorrow 09:00 · every 3 months · deadline Sun 25 Oct, 9 days · since Wed 14 Oct · 2 reminders"; "P2 · 2 h" followed by the three label chips; "You · waits for Collect the numbers"

#### Scenario: Facet without values is hidden
- **WHEN** a task has no assignee, no blockers and nothing waits for it
- **THEN** no Who line is shown, and "Assignee" and "Blocked by" are offered in the Add menu

#### Scenario: Same words as the row
- **WHEN** a task is due today, repeats every day and is marked for the evening
- **THEN** its When line starts "Today · evening · every day", in the date tone the row uses

#### Scenario: Origin opens its source
- **WHEN** the user presses Enter on the origin part of a task captured from `https://example.org/post`
- **THEN** the page opens in a new tab, no editor opens, the panel stays as it was, and Remove origin in the panel's header menu clears the origin as one offline-capable write

#### Scenario: Viewer reads the lines
- **WHEN** a viewer of a shared project opens one of its tasks
- **THEN** the facet lines render as text, no part opens an editor, and the Add menu is absent

#### Scenario: Import origin without a link at the foot
- **WHEN** the user opens a task imported from Todoist, whose origin has no link
- **THEN** the Where line shows its project without the origin, and "Imported from Todoist" is one quiet line after the notes

#### Scenario: Import origin with a link stays
- **WHEN** the user opens a task imported from Trello, whose origin links to the card
- **THEN** "Imported from Trello" is a part of the Where line that opens the card

#### Scenario: Layout in the panel
- **WHEN** the person's layout has Start, Do, Deadline and Labels Always, in that order, every other field If set, and they open a task due today in "Casa › Documenti" with priority 2
- **THEN** the lines read, in order, When "Start · Today · Deadline" with Start and Deadline faint, Labels with its faint placeholder, How "P2", Where "Casa › Documenti" (the other fields keep the default order, Priority before Project)

### Requirement: Add menu grouped by facet
The Add control SHALL list the properties that have no value under the headings Where, When, How and Who, each with its shortcut, omitting a heading with nothing under it and leaving out a field the person's layout hides, and SHALL end with **Customise fields…**, which opens Settings → Appearance → Layout at Fields. Picking an entry SHALL add the part to its facet line with its editor open and focused; closing the editor without a value SHALL remove the part again and focus the Add control.

#### Scenario: Add an estimate
- **WHEN** the user opens Add, picks Estimate under How, types `1h30` and presses Enter
- **THEN** the How line reads "Priority · 1 h 30", Priority in the faint tone of an unset part, and focus is on the new part

#### Scenario: Cancel leaves no trace
- **WHEN** the user picks Deadline from Add and presses Escape without a date
- **THEN** the When line is unchanged and focus is on the Add control

#### Scenario: Hidden field
- **WHEN** the person's layout hides Estimate and they open Add on a task without an estimate
- **THEN** Estimate is not offered, and the menu ends with Customise fields…
