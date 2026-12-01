## ADDED Requirements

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

## MODIFIED Requirements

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
