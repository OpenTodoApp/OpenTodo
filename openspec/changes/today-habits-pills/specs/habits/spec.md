## MODIFIED Requirements

### Requirement: Habits strip in Today
While Habits is on, Today SHALL show its habits as pills above its first task group, except on a phone, where they are one row (phone-ui "Habits as one row on Today") and the rest of this requirement applies to the wide list only, under a quiet "Habits" link that opens the Habits screen, without a group heading, count or fold. A pill SHALL stand for each habit whose current occurrence is due on the logical today or earlier and is not done, in part-of-the-day order. A habit done today SHALL stay until the day ends, its pill tinted with its hue. A pill SHALL be one line: the habit's day mark in its hue, small, as on the Habits screen (an empty ring while due, filled with a check when kept, half filled for the tiny version, and filled by its share of the day's amount for an amount habit), then the whole title, without a border. The measure with its span ("5 of last 7", "Back on track", "2 of 3 this week", "3 of 8 glasses") SHALL not be drawn on the pill; it SHALL be the pill's tooltip and be read to assistive technology. The mark SHALL check in the habit with one Undo. On a kept habit it SHALL be a pressed toggle that takes the check-in back. On an amount habit it SHALL add a step and be named for it, the unit named only for a step of more than one ("Add one to Water", "Add 2 glasses to Water"). The rest of the pill SHALL open the habit page, and both SHALL be reachable with the keyboard. Each pill SHALL be as wide as its mark and title need, and the pills SHALL flow along the row in part-of-the-day order and wrap onto more rows, so every habit shows; a title SHALL be cut only when it is wider than the list. Those habits SHALL then not be listed among Today's task rows, and SHALL not count toward the Today limit, as before. When no habit is due or done today, the row SHALL not be shown. While Habits is not decided or off, habits SHALL be ordinary Today rows, as before. The pills SHALL render from the device's rows and tallies only, offline too.

#### Scenario: No habit shown twice
- **WHEN** Habits is on and Read is due today
- **THEN** Read is a pill in Today's habits and not a row among Today's tasks

#### Scenario: A weekly habit on another day
- **WHEN** Run repeats `every mon, wed, fri` and today is Tuesday
- **THEN** Run has no pill

#### Scenario: Through to Habits
- **WHEN** the user presses "Habits" above the pills
- **THEN** the Habits screen opens

#### Scenario: Kept today
- **WHEN** the user presses the ring on Read's pill
- **THEN** Read is checked in with one Undo, its ring fills with a check, its pill takes Read's tint and stays there until the day ends, and pressing the ring again takes the check-in back

#### Scenario: An amount on its way
- **WHEN** Water's goal is 8 glasses and 3 are logged today
- **THEN** Water's ring is filled by three eighths, its pill's tooltip reads "3 of 8 glasses", and its ring is named "Add one to Water"

#### Scenario: A laptop
- **WHEN** seven habits are due today and the list is 950 px wide
- **THEN** all seven show as one-line pills in part-of-the-day order, each as wide as its title, the ones that do not fit on the first row on a second row

#### Scenario: A long title and a weekly count
- **WHEN** "Lift at the gym after work and stretch" is due today, with 1 of its 4 times this week kept
- **THEN** its pill shows the whole title on one line, and its tooltip reads "1 of 4 this week"

#### Scenario: Narrow screen
- **WHEN** nine habits are due today and the list is 500 px wide
- **THEN** all nine show as pills over a few rows, and there is no "+N" link

#### Scenario: What is left
- **WHEN** eight habits are due today on a 500 px wide list and three of them are kept
- **THEN** all eight show as pills, the three kept ones tinted with their hues, and no "+N" link counts what is left

#### Scenario: A phone shows one row
- **WHEN** Habits is on and Read and Stretch are due today on a 390 px phone
- **THEN** Today shows one row "Habits" reading "0 of 2" above its tasks, no habit pills, and Read and Stretch are not task rows
