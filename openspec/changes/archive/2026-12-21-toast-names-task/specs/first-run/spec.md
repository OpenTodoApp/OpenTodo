## MODIFIED Requirements

### Requirement: One-time suggestions
The app SHALL offer two features at the moment they would help, each as the second control of a toast that the person's own action shows, never as a dialog, banner or row, and each at most once per account:
- **Track as a habit**: when the person completes, from a list, the panel or the calendar, an occurrence of a repeating task with a calendar rule that is not a habit, and its series then holds at least three completed occurrences, while the current workspace allows Habits and the person's Habits choice is not off. The completion toast SHALL keep its Undo. The control SHALL mark the series as a habit and, while the Habits choice is not decided, turn Habits on in the same batch, then say "Tracked as a habit".
- **Repeat every day** or **Repeat every week**: when the person adds, from a list's quick add, a top-level task with no repeat rule and no date whose title, trimmed and compared without case, matches at least two other top-level tasks without a repeat rule completed in the last 35 days. The median gap between their completion days SHALL pick every day (two days or less) or every week (more). The control SHALL set that rule on the new task as one step with Undo.

Offering a suggestion SHALL write its id into the additive preference `tips` (a comma-separated list; clients SHALL keep ids they do not know) as an ordinary operation, synced to the person's devices, written offline through the outbox and converging by last-writer-wins. A suggestion whose id is in `tips` SHALL never be offered again on any device of the account. Suggestions SHALL never be offered on a demo instance.

#### Scenario: Third run
- **WHEN** a user with Habits not decided completes "Run", `every day`, for the third time
- **THEN** the toast reads "“Run” completed" with Undo and "Track as a habit", and activating it marks "Run" as a habit, turns Habits on, and says "Tracked as a habit"

#### Scenario: Offered once
- **WHEN** the same user later completes "Stretch", `every day`, for the third time, on their phone after sync
- **THEN** the toast shows Undo only

#### Scenario: Habits off
- **WHEN** a user who turned Habits off completes a daily task for the third time
- **THEN** no suggestion is offered and `tips` is unchanged

#### Scenario: Same task every week
- **WHEN** a user completed "Water the plants" on the 1st and the 8th, and on the 15th adds "water the plants " in the Inbox
- **THEN** a toast offers "Repeat every week", and activating it gives the new task `every week` with Undo

#### Scenario: A date was typed
- **WHEN** the same user instead adds "Water the plants tomorrow"
- **THEN** the Inbox's toast says where the task went, and no repeat suggestion is offered

#### Scenario: Offline
- **WHEN** the suggestion is offered while the device is offline
- **THEN** `tips` is written through the outbox, the action works offline, and after sync no device offers that suggestion again
