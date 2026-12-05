## ADDED Requirements

### Requirement: Subtasks on a card
On a project's board, a card whose task has at least one non-deleted direct subtask SHALL show its subtask count as a disclosure that unfolds and folds the card's open direct subtasks as a checklist under the title, before the notes preview and the property row. A card SHALL be folded by default; the person's choice SHALL be kept per card on that device only, never written as an operation and never synced, and SHALL be independent of the list's subtask fold. The checklist SHALL list at most 8 open direct subtasks in their manual order, each as a checkbox and the title on one line, a subtask with subtasks of its own followed by its own count; with more open subtasks it SHALL end with "n more", which opens the parent. Ticking a checkbox SHALL complete the subtask with the same operation as the list and the task panel, applied locally at once, working offline and converging field by field with the greater timestamp winning; the item SHALL leave with the completion feedback, the card's count and ring SHALL update from local data, Undo SHALL reopen it, and completing the last open subtask SHALL bring the offer to complete the parent. A read-only board SHALL show the checkboxes disabled. Activating a subtask's title SHALL open that subtask. A drag that starts on the checklist SHALL drag the parent card; subtask items SHALL be neither drag sources nor drop targets. The disclosure SHALL be a button in the card's Tab order, named "Show subtasks" or "Hide subtasks" with the count as its description, exposing `aria-expanded` and controlling the checklist, a list named after the task; on a coarse pointer the disclosure and each checkbox SHALL have a target of at least 44 by 44 CSS pixels. A folded card SHALL render no subtask, and a change to a subtask SHALL re-render only its parent's card. Boards of saved views and dashboards SHALL keep the count as it is.

#### Scenario: Unfold a card
- **WHEN** "Plan trip" on the board of "Holidays" has five subtasks, two completed, and the user clicks its "2/5"
- **THEN** the card shows "Flights", "Hotel" and "Car" with checkboxes under its title, the disclosure is announced as expanded, and the other cards are unchanged

#### Scenario: Folded by default
- **WHEN** a project with parent tasks opens as a board on a device where no card was unfolded
- **THEN** every card shows its title and property row with the count, as before this change, and no subtask

#### Scenario: Tick from the card offline
- **WHEN** the device is offline, "Plan trip" is unfolded and the user ticks "Hotel"
- **THEN** "Hotel" leaves the checklist with the completion feedback, the card reads "3/5" with its ring three-fifths full, and the completion reaches the person's other devices after sync

#### Scenario: Concurrent edits
- **WHEN** "Hotel" is ticked from the card on the laptop while the phone renames it, both offline, and both sync
- **THEN** both devices end with "Hotel" completed under its new title

#### Scenario: Last open subtask
- **WHEN** "Car" is the last open subtask of the unfolded "Plan trip" and the user ticks it
- **THEN** the offer to complete "Plan trip" appears, and "Plan trip" stays open until the user accepts it

#### Scenario: Fold kept on the device only
- **WHEN** the user unfolds "Plan trip" on the laptop, reloads the board and later opens it on the phone
- **THEN** the laptop shows "Plan trip" unfolded after the reload and the phone shows it folded

#### Scenario: Many subtasks
- **WHEN** "Move house" has twelve open subtasks and the user unfolds its card
- **THEN** the card lists the first eight in their order, then "4 more", which opens "Move house"

#### Scenario: Viewer of a shared project
- **WHEN** a viewer of the shared project "Launch" unfolds a card
- **THEN** the subtasks are listed with their checkboxes disabled

#### Scenario: Drag an unfolded card
- **WHEN** the user drags the unfolded "Plan trip" by one of its subtask lines to the column "Doing"
- **THEN** "Plan trip" moves to "Doing" with its checklist, the placeholder has the unfolded card's height, and no subtask changes its parent

#### Scenario: Keyboard and screen reader
- **WHEN** a card is focused and the user presses Tab, then Enter
- **THEN** focus reaches the "Show subtasks" button, described as "2 of 5 subtasks completed", Enter unfolds the checklist with focus left on the button, now named "Hide subtasks", and the next Tab reaches the first subtask's checkbox

#### Scenario: Phone board
- **WHEN** a board is shown at 390 px on a touch screen and the user taps "2/5" on a card
- **THEN** the checklist unfolds, the disclosure and every checkbox measure at least 44 by 44 CSS pixels, and tapping a subtask's title opens that subtask's page

#### Scenario: Saved view board unchanged
- **WHEN** a saved view in the Board layout shows a parent whose subtask also matches the view
- **THEN** the subtask is its own card as before and the parent's count is not a disclosure
