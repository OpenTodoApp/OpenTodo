## MODIFIED Requirements

### Requirement: Review screen and sidebar marker
The web app SHALL show Review at `/review`, reachable from the sidebar and by `g` then `r`. Review SHALL show one step at a time as a guided sequence. A progress indicator above the step SHALL show the seven steps in order as circles, each step marked done or current; every step in the indicator SHALL open that step directly, its target SHALL be at least 44 × 44 px on a touch screen, and the indicator SHALL fit a 375 px wide screen without horizontal scrolling. The indicator SHALL draw no phase names and no counts on its circles; each step's accessible name SHALL carry its phase and what is left. The current step SHALL be shown in one card with a short explanation of what is left, its content and its main action, without an icon tile, a visible position line, a status badge or, from 640 px where the stepper names the step, a title row (below 640 px the title is one line at the body size); its title, position and phase ("Step 3 of 7 · Get current") SHALL be available to assistive technology. Back and Next buttons in the card's footer, as in Close the day, SHALL move to the previous and next step, `[` and `]` SHALL do the same, and on the last step Next SHALL be "Finish review". The page header SHALL hold no "Finish review" of its own and no line on when the last review was (the sidebar entry says it). Moving to a step SHALL move focus to its title. Lists inside a step SHALL use the list shortcuts, and the project walk SHALL use its card keys. The Daily check and the Monthly look SHALL be in the header's menu. The sidebar entry SHALL show when the last review was and the markers of the Rhythm markers requirement. The screen SHALL open on the first step that is not done. The screen only reads local rows and writes through the op log, so it works offline and follows changes from other devices as they sync.

#### Scenario: Review due
- **WHEN** the last review was finished nine days ago
- **THEN** the sidebar's Review entry carries a "due" marker and a text alternative, and opening it starts on the first unfinished step

#### Scenario: Keyboard path
- **WHEN** the user presses `g` then `r`, presses `]` until the Projects step is shown, and presses `q`
- **THEN** Review opens, each `]` shows the next step with focus on its title, the project walk shows its first card, and quick add opens scoped to that project

#### Scenario: Jump from the progress indicator
- **WHEN** the user is on the Inbox step and selects the Someday step in the progress indicator
- **THEN** the Someday step's card is shown, a screen reader hears "Step 7 of 7 · Get creative", the indicator marks it current, and focus moves to the step's title

#### Scenario: Phone width
- **WHEN** Review is shown on a 375 px wide touch screen
- **THEN** all seven steps are visible in the progress indicator without horizontal scrolling, each with a 44 px target, no phase name or count badge is drawn, and Back and Next are reachable below the step

#### Scenario: Everything done
- **WHEN** every step is done
- **THEN** the screen says so in a card that holds "Finish review" as its primary action, the last step's Next is "Finish review", the page header has none, and finishing shows the time and returns focus to the current step's title

### Requirement: Close the day steps
Close the day SHALL be a guided sequence of three steps: Done, What moves, and Tomorrow's first thing.
- A progress indicator SHALL fit 360 px. It SHALL be the weekly review's: a numbered circle and the name of each step, the current one filled, without a phase row. A step passed SHALL be drawn and spoken alike: done with a check, except What moves, drawn with an arrow and spoken as decided, not moved yet.
- One step SHALL be shown at a time in the weekly review's step card: its content, then Back at the start of the card's footer and Next at its end. The card SHALL have no icon, no visible position and, from 640 px where the stepper names the step, no title row; the position ("Step 1 of 3") and the title SHALL be spoken, and below 640 px the title SHALL be one line at the body size.
- `[` and `]` SHALL move between steps, and focus SHALL move to each step's title.
- "Close the day" SHALL be offered on every step: as a secondary action before Next on the first two steps and as the primary action on the last. The same actions SHALL be offered at every width; the footer may wrap between actions but never inside a label. Closing from an earlier step SHALL apply every decision made so far, and the default for any task not decided.
- Every step SHALL work offline from local rows.

The day being closed SHALL be the user's logical today at the moment the screen opened. It SHALL stay that day until the screen is left, whatever the clock does meanwhile. The figures, the tasks offered, the meaning of "Tomorrow", the carry-over record and the close all refer to it.

#### Scenario: Walk the three steps
- **WHEN** the user opens Close the day and presses `]` twice
- **THEN** the screen shows What moves, then Tomorrow's first thing with the third dot of the progress indicator current, the primary action reads "Close the day", and each move puts focus on the step's title

#### Scenario: One family with the weekly review
- **WHEN** the user opens Close the day on its first step
- **THEN** the stepper shows three numbered circles named What got done, What moves and Tomorrow's first thing, a screen reader hears "Step 1 of 3" and "What got done", and Next is in the card's footer as in the weekly review

#### Scenario: Phone width
- **WHEN** Close the day is shown on a 360 px wide screen in English, German, French, Russian or Arabic
- **THEN** nothing scrolls sideways, the three steps are visible in the progress indicator, each row's menu stays on its title's line and its decision takes the line under it with every word whole, and Back and Next are at the step's end on one line each

#### Scenario: Closing across midnight
- **WHEN** the day start is `00:00`, the user opens Close the day at 23:59 on Wednesday with three tasks unfinished, leaves them on Tomorrow, and closes at 00:02 on Thursday
- **THEN** the figures stay Wednesday's, the three tasks are due Thursday, the close is recorded for Wednesday, and Thursday's Today offers "Close the day" for Thursday

#### Scenario: Skip to the close
- **WHEN** the user opens Close the day with four unfinished tasks and activates "Close the day" on the first step
- **THEN** the four tasks are due tomorrow, the day is closed, and Done for today is shown
