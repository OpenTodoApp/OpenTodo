## ADDED Requirements

### Requirement: Task fields preference
Each user SHALL be able to lay out the fields of a task in Settings → Appearance → Layout → Task details under **Fields**: Do, Time sector, Start, Deadline, Reminder, Repeat, Priority, Estimate, Energy, Assignee, Blocked by, Location, Labels, Project, Section and Parent task, in the person's order, each **Always**, **If set** or **Hidden**. Each row SHALL have a drag handle that Alt+↑ and Alt+↓ move, announcing the new position, and Move up and Move down in its menu; **Reset** SHALL return to the default once the layout differs from it. Every field SHALL be listed whatever features the current workspace has on. The default SHALL be Do, Reminder and Project Always and every other field If set, in the order above. The side panel, the task page and the phone's task page SHALL follow the layout (see `web-app` "Task facts: what is set, and Add", "Task panel facets" and `phone-ui` "What a task could have, in one Add row").

The layout is an additive field of the user's preferences row, a setting and never content: written offline through the outbox, converging by last-writer-wins on the whole layout, and included in the export. Without a stored layout every surface SHALL show what it shows by default. On read, a stored field that is unknown or repeated SHALL be ignored and kept, and a field the stored layout lacks SHALL follow the listed ones in the default order with its default mode. The surfaces read the layout from the local preferences row, so it is right offline and follows a change from another device after sync.

#### Scenario: Always show the dates
- **WHEN** the person sets Start, Do, Deadline and Labels to Always, Reminder and Project to If set, and moves the four to the top of Fields
- **THEN** every task they may change shows those four in that order, each in a quiet tone with its action while empty ("Set a start"), at once on this device and on their other devices after sync

#### Scenario: Hide a field
- **WHEN** the person sets Energy to Hidden
- **THEN** Add no longer offers Energy on any task, and a task that has an energy level still shows it

#### Scenario: Move a field
- **WHEN** focus is on the Deadline row's handle and the person presses Alt+↑
- **THEN** Deadline moves one place up, the new position is announced, and the tasks show it in that place

#### Scenario: Reset
- **WHEN** the person chooses Reset under Fields
- **THEN** the stored layout is cleared and every surface shows its default again

#### Scenario: Offline
- **WHEN** the person changes Fields while offline
- **THEN** the task surfaces follow it at once, and the change syncs when the device is back online

#### Scenario: Older client
- **WHEN** a client that predates this change syncs a stored layout
- **THEN** it shows its own layout and keeps the field unchanged
