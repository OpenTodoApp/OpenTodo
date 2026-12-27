## ADDED Requirements

### Requirement: Completed tasks at the end of every list
Inbox, Upcoming, Anytime, Someday, Assigned to me, a label's page and a place's page SHALL end with a **Completed** group, closed by default, with its count on the heading, as a project's list does, unless Completed tasks reads Hide in the list's Display options. The group SHALL hold the completed tasks the list would hold if they were open: with the same project, label, place, date, assignee, archived-project and filter rules; Upcoming's SHALL hold only tasks dated after today. Skipped occurrences and deleted tasks SHALL be left out, and of a repeating task only the occurrence completed most recently SHALL be listed. A label's page and the Inbox SHALL order the group by their own Order by, most recently completed first under manual order; the other lists SHALL order it most recently completed first. The group SHALL not be shown while it would be empty.

Completing a task SHALL move it into the group; its circle there SHALL reopen the task and return it among the open ones. Whether the group is open SHALL be remembered per list on the device. Completed tasks SHALL never count in a list's count, the sidebar or the icon badge. The group SHALL be worked out on the device from its own tasks, SHALL work offline, and SHALL follow completions, reopenings and edits synced from other devices, so devices holding the same tasks show the same group. It SHALL be the same on the phone and in the native lists. Today SHALL keep Done today (OpenSpec `today-closed-list`), and saved views SHALL keep the choice they have.

#### Scenario: Ticked by mistake
- **WHEN** the user ticks "Buy stamps" in the Inbox, unfolds Completed at the end of the list and clicks its circle
- **THEN** "Buy stamps" is open again among the Inbox's open tasks, without leaving the Inbox

#### Scenario: Upcoming
- **WHEN** a task dated next Friday and a task dated last Friday are both completed
- **THEN** Upcoming's Completed group lists the first and not the second

#### Scenario: Label
- **WHEN** the label "errand" is on two completed tasks, one of them in an archived project
- **THEN** the label's page ends with "Completed 1", holding the other one

#### Scenario: Repeating task
- **WHEN** "Water the plants" with the label "home" was completed on each of the last five days
- **THEN** the label's Completed group lists it once, by the latest occurrence

#### Scenario: Completed on another device
- **WHEN** the phone completes a task of Anytime offline and then syncs
- **THEN** the laptop's Anytime moves the task into its Completed group without a reload, and both devices show the same count

#### Scenario: Counts
- **WHEN** the Inbox holds two open tasks and five completed ones
- **THEN** its count reads 2 and its Completed heading reads 5

## MODIFIED Requirements

### Requirement: Completed group in a project
Outside a reusable list (OpenSpec `reusable-lists`), a project's Display options SHALL offer **Completed tasks** (Hide or Show) in the list layout and in the board layout, one personal synced choice per project shared by both layouts. Until it is chosen, the list SHALL show them and the board SHALL hide them; the Project menu SHALL NOT offer it. While shown, the project's list SHALL end with a "Completed" group holding every completed (not skipped) task of the project that its filters let through, in the list's Order by (`list-display-options` "Grouping and order of a project or label list"), the same order as the open tasks; under manual order, the default, most recently completed first, and the project's board SHALL end with a Completed column (`sections-and-boards` "Completed column on a project board"). The group SHALL be closed by default with its count on the heading, and its open or closed state SHALL be remembered on the device. Completing a task SHALL move it into the group; unticking a task in the group SHALL reopen it and return it among the open tasks. While hidden and the project has completed tasks, a list with open tasks SHALL end with one line, "n completed tasks hidden by display options" and a Show link that chooses Show. The timeline SHALL be unchanged. In a reusable list the group SHALL always be shown, headed "Completed" like any other, whatever is stored, the panel SHALL NOT offer the choice, and the hidden-tasks line SHALL NOT appear. A completed task's circle SHALL show the filled check without the priority ring. The choice SHALL work offline, reach the user's other devices after sync, and converge by the last writer.

#### Scenario: Groceries reused
- **WHEN** a user opens a Groceries project where Milk and Eggs were ticked off, Eggs last, and unfolds the Completed group
- **THEN** the group's heading reads "Completed 2", Eggs is listed above Milk, both show a ticked circle, and unticking Milk puts it back among the open tasks

#### Scenario: Off by default
- **WHEN** a user opens the board of a project they never chose anything for
- **THEN** it has no Completed column, while its list ends with the folded Completed group

#### Scenario: Hidden
- **WHEN** a user chooses Completed tasks: Hide in a project where two tasks were completed
- **THEN** no Completed group is shown, the list ends with "2 completed tasks hidden by display options · Show", and Show brings the group back on every device

#### Scenario: Board layout
- **WHEN** a project where nothing was chosen is shown as a board and the user opens Display options
- **THEN** Completed tasks reads Hide, and choosing Show ends the board with a folded Completed column

#### Scenario: One preference for both layouts
- **WHEN** the user chooses Completed tasks: Show on the board of "Renovation" and switches to the list layout
- **THEN** the list ends with the Completed group, and after sync the user's phone shows it in both layouts too

#### Scenario: Reusable list ignores the device preference
- **WHEN** a project whose completed tasks were hidden, by the synced choice or by the device's old one, is made a reusable list and Milk was ticked off
- **THEN** the list ends with "Completed 1" holding Milk, and Display options offers no Completed tasks

#### Scenario: A list ordered by name
- **WHEN** the Groceries project is ordered by Name, Z to A, and Milk and then Eggs were ticked off
- **THEN** its Completed group lists Milk above Eggs, and in manual order Eggs above Milk
