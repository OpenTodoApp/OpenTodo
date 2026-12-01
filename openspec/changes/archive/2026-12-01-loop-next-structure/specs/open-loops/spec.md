## MODIFIED Requirements

### Requirement: Loop home
The app SHALL offer a Loop home at `/loop`, reachable in every mode from the More group, the command palette and `g` then `Shift+L`, and as a start view. It SHALL show, in this order:

1. **The Next step card**: one sentence naming the next move's reason and one primary button that performs it. The next move is the first of:
   - Clarify, when the Inbox is not empty ("n things in the Inbox are waiting.");
   - Place, when a project has no next action ("n projects have no next action.");
   - Review, when a rhythm is due (naming the rhythm);
   - Do, when a next action exists ("n next actions are ready.");
   - else Catch ("Your loops are closed.").

   The button SHALL open the move in place, except that a due rhythm opens its own screen. It SHALL be the page's only primary action.
2. **The stepper**: one item per move, in method order (Catch, Clarify, Place, Do, Review). Each item holds the move's name and either its live count, computed on the device, or a done mark in the success colour when the move has no work. Review instead shows whether a rhythm is due. Only the next move SHALL carry the accent, and no item SHALL be a disabled control.

   | Move | Count | Open in place |
   | --- | --- | --- |
   | Catch | open Inbox tasks | the capture field labelled "Catch into the Inbox", the latest captures and a link to the Inbox |
   | Clarify | open Inbox tasks | the triage card on the first Inbox task with its decisions, and how many are left |
   | Place | projects without a next action | those projects, then the stalled projects, as two groups with their counts, each row with its facts and actions ("Place facts and actions"), and a link to the review's project walk |
   | Do | next actions | Today's focus with how many of the chosen tasks are done (or an offer to start the Daily check), then next actions by context, and a link to Next |
   | Review | rhythms due | the Daily check, the weekly review and the Monthly look, each with when it was last done and whether it is due and opening its screen, then "Day: closed <time>" or "Close the day" |

   Counts SHALL be numerals with tabular figures, with the unit in the accessible name. ← and → SHALL move between items while the stepper has focus, and Enter or a click SHALL open the item's move below the stepper or close it when it is open.
3. **The Loop pulse line** (see the Loop pulse requirement).
4. **The open move**, when one is open, as one card: a header with the move's icon, name, its count or how many are left, and Close; its groups separated by hairlines; and the move's link ("Open the Inbox", "Walk your projects", "Open Next") as the card's footer row. Every move SHALL use the same card.

Opening a move SHALL set the address to `/loop/<move id>` without leaving the page. Back SHALL close it, and opening that address SHALL show the Loop home with that move open. At `/loop` no move is open. Below 768 px the stepper SHALL be one row without horizontal scrolling, and an open move SHALL take the screen as a page with Back. The page SHALL have no capture field outside Catch; quick add keeps creating in the Inbox from the Loop home.

The page SHALL work offline and reflect remote changes live. The stepper SHALL read in order as a list for assistive technology, each item named with its move and count. The loading state SHALL have the same shape as the loaded page.

#### Scenario: Morning on the Loop home
- **WHEN** the Inbox holds 7 tasks, two projects have no next action, and the weekly review was finished 9 days ago
- **THEN** the Next step card reads "7 things in the Inbox are waiting." with the primary button "Clarify", the stepper shows Catch and Clarify with 7, Place with 2 and Review as due, only Clarify carries the accent, and activating the button opens the triage card on the first Inbox task below the stepper at `/loop/clarify`

#### Scenario: Capture from the Loop home
- **WHEN** the user opens Catch, types "Call the plumber" into "Catch into the Inbox" and presses Enter
- **THEN** the task is in the Inbox, Catch and Clarify show one more, the capture is first among the latest captures, and focus stays in the field

#### Scenario: Next move moves on
- **WHEN** the Inbox is emptied in the Clarify move while one project has no next action
- **THEN** Clarify shows a done mark, the Next step card reads "1 project has no next action." with "Walk your projects", and Place carries the accent

#### Scenario: Loop closed
- **WHEN** the Inbox is empty, every project has a next action and the Daily check and weekly review are not due, and a next action exists
- **THEN** Catch, Clarify and Place show done marks, the Next step card names Do with "Go to Next", and no control is disabled

#### Scenario: A capture from another device
- **WHEN** the Loop home is open and another device captures a task into the Inbox, which syncs
- **THEN** the Catch and Clarify counts rise by one without a reload, and the Next step card's sentence follows

#### Scenario: Keyboard path
- **WHEN** the user presses `g` then `Shift+L`, tabs to the stepper, presses → three times and Enter
- **THEN** the Do move opens below the stepper at `/loop/do`, and Back closes it with focus on the Do item

#### Scenario: Phone width
- **WHEN** the Loop home is shown on a 360 px wide screen and the user opens Place
- **THEN** the Next step card and the five moves in one row are shown without horizontal scrolling, and Place opens as a page with Back

#### Scenario: Close the day from the Review move
- **WHEN** the day is not closed, the Inbox is empty and the user opens Review and activates "Close the day"
- **THEN** the Close the day screen opens on its first step, and after closing it the Review move reads "Day: closed" with the time, while the Inbox's done mark and the next move are unchanged

#### Scenario: Day closed on another device
- **WHEN** the Loop home is open on the laptop with Review open, and the phone closes the day, which syncs
- **THEN** the Review move's line changes to "Day: closed" without a reload

#### Scenario: Deep link
- **WHEN** the user opens `/loop/place` directly
- **THEN** the Loop home is shown with Place open below the stepper

#### Scenario: Add a next action in place
- **WHEN** Place lists "Kitchen renovation" without a next action and the user types "Call the tiler" into its field and presses Enter
- **THEN** the task is created in that project as its next action, the project leaves the list, and Place's count drops by one

#### Scenario: The open move is one card
- **WHEN** the user opens Place on a 1280 px screen
- **THEN** Place shows as one card below the stepper with "Place", its count and Close in its header, the two groups inside it, and "Walk your projects" as its footer row

## ADDED Requirements

### Requirement: Place facts and actions
The Place move SHALL list, in two groups each headed with its count, the working projects without a next action ("Without a next action") and the stalled projects that are not in the first group ("Stalled"). Each row SHALL show the project as a link, one line of facts computed on the device from the local rows, and its actions.

Facts of a project without a next action, in this order, each only when it applies:
- what it holds: "n in Someday", "n waiting", or "Empty";
- the last completion in the project: "Nothing done since <day and month>", or "Nothing done yet" when none was ever completed and it has open tasks;
- "n open", the open top-level tasks;
- "n from earlier", the open tasks whose do-on date is before the user's local date.

Facts of a stalled project SHALL lead with why it is stalled: "No progress in n weeks", counted from its last completion or, when none, from the creation of its oldest open task; then "n open" and "n from earlier".

Actions:
- a project without a next action: its field to add or choose a next action (choose-next-action);
- a stalled project with a next action: that task's title and "Do today", which plans it for the user's local date as one edit with Undo;
- every row: a menu with "Doesn't need a next action" and "Put in maintenance" (both for those who may change the project's fields; each one edit with Undo, after which the project leaves the list) and "Open project".

Everything SHALL work offline and follow remote changes live.

#### Scenario: Why Family is stalled
- **WHEN** "Family" has a next action "Plan the trip", 4 open tasks, one planned for last Monday, and nothing completed since 3 October, and today is 1 December
- **THEN** Place lists "Family" under "Stalled" with "No progress in 8 weeks · 4 open · 1 from earlier", "Plan the trip" and "Do today"

#### Scenario: Do today
- **WHEN** the user activates "Do today" on "Family"
- **THEN** "Plan the trip" is planned for today, a toast offers Undo, and it shows in Today

#### Scenario: A project that needs no next step
- **WHEN** the owner chooses "Doesn't need a next action" on "Family" in Place
- **THEN** "Family" leaves Place, Place's count follows, and a toast offers Undo

#### Scenario: Without a next action
- **WHEN** "Learn Italian" has two Someday tasks and nothing completed yet
- **THEN** Place lists it under "Without a next action" with "2 in Someday · Nothing done yet · 2 open" and its field

