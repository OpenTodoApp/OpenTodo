## MODIFIED Requirements

### Requirement: Skeleton loading
While a list, the panel or a settings page waits for local data, it SHALL show skeleton rows in the row's shape, never a spinner or a "Loading…" sentence; the skeleton SHALL be replaced in place. A screen SHALL draw what depends on its local data only once that data has been read, never an empty state, empty groups, a header that is replaced, or a sidebar group that opens and then folds first: a list, a project and Statistics draw nothing below the shell until then, and the Plan, Projects and Updates show their skeleton. The calendar's Day, Week and Month SHALL keep their grid's frame (the weekday header, the cells, the hour lines) while the tasks are read and leave out what would read as an empty day: a day's load ("0m / 8h"), the Unscheduled lane's word, slots ("0 of 0 done") and "Nothing planned.", keeping their room so nothing moves when the tasks arrive. A settings section whose cards ask the server SHALL draw its cards together once each has its first answer, waiting at most 600 ms, so a card that grows with its answer does not push the cards below it. On these screens the audit's layout shift (M12) SHALL stay at or below 0.1 at every width.

#### Scenario: Cold start
- **WHEN** the app opens before the local database has answered
- **THEN** the content column shows skeleton rows that are replaced by tasks without a layout jump

#### Scenario: Project opens with its tasks
- **WHEN** a project with three sections opens on a phone before the local database has answered
- **THEN** the sections appear with their tasks in one step, without first showing empty sections or "This project has no open tasks"

#### Scenario: Subtitle arrives on a phone
- **WHEN** the Inbox opens at 360 px with planned tasks without a project
- **THEN** the Inbox's own tasks appear in one step, and nothing appears under the title or after the list later

#### Scenario: Settings cards answer at different times
- **WHEN** Settings → Integrations opens and the app passwords answer 200 ms after the calendar feeds
- **THEN** the section's cards appear together when the last first answer arrives, and after 600 ms they appear in any case

#### Scenario: Later reloads do not hide the page
- **WHEN** the user creates an app password and the list reloads
- **THEN** the section stays visible while it reloads

#### Scenario: The calendar opens with its tasks
- **WHEN** the Day, the Week or the Month opens before the local database has answered
- **THEN** the grid's frame is drawn at once without load figures, slots, the lane's word or "Nothing planned.", and the tasks and figures then appear in place without moving the grid

### Requirement: Phone header actions
Below 768 px a list SHALL show its actions in the shell's bar and its overflow menu, never as a row of controls between the bar and the quick add, so the rule "Nothing between the header and the list" holds at every width. The bar SHALL show at most two visible actions: Process the Inbox in the Inbox, the Ask action in Today when the assistant is available, and the page's display options; Display mode, "Select tasks", "Filter…", the quick filters and the rest SHALL be in the overflow, so the bar has no Filter button and the title has that room. A group of choices in the overflow (a project's Layout) SHALL be one item showing the current choice as its line and opening the choices, so the page's own items take one short group before the project's actions. In Upcoming and a project, "Filter…" SHALL open the list's Filter menu as a sheet (OpenSpec `filter-queries`, "Quick filters menu"), whose first choices are the quick filters the person shows, and give focus back to the overflow's button when it closes; there the quick filters SHALL NOT be repeated in the overflow. Elsewhere the quick filters the person shows SHALL be reached from the overflow under "Filter by duration", in their order, each a checkable item reached with the menu's keyboard model, with the active one checked; choosing one SHALL close the menu and return focus to its button. The Inbox SHALL have no subtitle: its planned tasks without a project are the last group of its list (OpenSpec `web-app`, "Standard views"). An active duration filter SHALL show as one chip in the bar, not above the list: the filter icon and a clear mark in the accent-soft tone, at most 48 px wide and at least 44 px high to the touch, named "Clear filter" and preceded by the filter's name for assistive technology; activating it SHALL clear the filter. From 768 px the header SHALL keep its Filter action and the chip with the filter's name. The filter is a per-device choice applied to local data, so this is presentation only: it writes nothing, behaves the same offline and needs no convergence.

#### Scenario: Today on a phone
- **WHEN** Today with ten tasks opens on a 390×844 phone
- **THEN** the only chrome above the first task is the bar, Today's head (the title, the date line and the briefing) and the quick add, Display mode is in the bar's overflow, and at least four tasks are visible without scrolling

#### Scenario: Inbox on a phone
- **WHEN** the Inbox with eight tasks and three planned tasks without a project opens on a phone
- **THEN** the bar shows "Process" as a visible action, the Inbox's count once in its head ("8 to sort"), no subtitle, and no row of controls under it; the three planned tasks are the folded group at the end of the list

#### Scenario: A project on a small phone
- **WHEN** a project opens on a 360 px screen with no filter on
- **THEN** the bar shows the menu button, the project's name, Display options and the project menu, and no Filter button

#### Scenario: A project's menu on a phone
- **WHEN** the user opens the project menu in the bar of a project shown as a list on a 390 px phone
- **THEN** it starts with Layout (its line reading "List"), Add a note, Select tasks, Display options and Filter…, then Share project and the project's actions, with no list of layouts or quick filters of its own; choosing Layout shows List, Board, Timeline and Calendar with List checked

#### Scenario: Filter chip in the bar
- **WHEN** the user opens the menu in the bar of a project on a phone, chooses "Filter…" and picks "Quick wins"
- **THEN** the list is filtered, one chip with the filter icon and a clear mark appears in the bar, and the first task keeps its place under the quick add

#### Scenario: Filter by keyboard
- **WHEN** the user focuses the project menu's button on a 360 px screen, presses Enter, types "fil", presses Enter, then types "quick" and presses Enter
- **THEN** the Filter menu opens with "Quick wins" among its first choices, focus is on "Quick wins" after typing, and the list is filtered after Enter

#### Scenario: Clear from the bar
- **WHEN** "Quick wins" is on in a project on a phone and the user taps the chip in the bar
- **THEN** the filter is cleared, the chip is gone and the Filter menu shows no choice checked

#### Scenario: Upcoming's query filter
- **WHEN** the user opens the bar's menu on Upcoming on a phone, chooses "Filter…" and then "Custom…"
- **THEN** the Filter sheet shows the query step with focus in the query field, and closing it puts focus on the menu's button

#### Scenario: Wider screens
- **WHEN** a project is open on a 1280 px screen and "Quick wins" is on
- **THEN** the header shows the Filter action and a "Quick wins" chip with a clear control, and the project menu has no "Filter by duration" group

## ADDED Requirements

### Requirement: A cut value ends in an ellipsis
A row's property cell (its project, labels, date or estimate) whose value is wider than its slot SHALL end in an ellipsis, never be cut mid-word at the slot's edge, and the whole value SHALL stay in its accessible name or its tooltip.

#### Scenario: A long project name in Today
- **WHEN** Today lists a task of "Home renovation with a rather long project name" at 1280 px
- **THEN** the project cell reads "Home renovation wit…" inside its slot, and resting the pointer on it or focusing it shows the whole name
