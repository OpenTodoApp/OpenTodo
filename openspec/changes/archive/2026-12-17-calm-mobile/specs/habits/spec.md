## MODIFIED Requirements

### Requirement: Habits strip in Today
While Habits is on, Today SHALL show its habits as cards above its first task group, except on a phone, where they are one row (phone-ui "Habits as one row on Today") and the rest of this requirement applies to the wide list only, under a quiet "Habits" link that opens the Habits screen, without a group heading, count or fold. A card SHALL stand for each habit whose current occurrence is due on the logical today or earlier and is not done, in part-of-the-day order. A habit done today SHALL stay until the day ends, its card tinted with its hue. A card SHALL show the habit's day mark in its hue, as on the Habits screen: an empty ring while due, filled with a check when kept, half filled for the tiny version, and filled by its share of the day's amount for an amount habit. It SHALL also show the title and, on a wide list, the measure with its span ("5 of last 7", "Back on track", "2 of 3 this week", "3 of 8 glasses"); the titles of a row SHALL line up whether or not a card has a measure. On a narrow list the mark SHALL sit above the title and the measure SHALL be read to assistive technology only. The mark SHALL check in the habit with one Undo. On a kept habit it SHALL be a pressed toggle that takes the check-in back. On an amount habit it SHALL add a step and be named for it, the unit named only for a step of more than one ("Add one to Water", "Add 2 glasses to Water"). The rest of the card SHALL open the habit page, and both SHALL be reachable with the keyboard. On a wide list each card SHALL be as wide as its mark, title and measure need, up to about 16 rem, and the cards SHALL flow along the row in part-of-the-day order and wrap onto more rows, so every habit shows. A long title SHALL wrap to a second line before it is cut, and the measure SHALL never be cut. On a narrow list the cards SHALL share one row, each the width of one column of an even grid that larger text makes wider; the habits that do not fit SHALL fold into a narrow "+N" link at the end of the row that opens the Habits screen, N being the number of folded habits not yet kept today; at least one habit SHALL show beside it. When every folded habit is kept, the link SHALL not be shown. Those habits SHALL then not be listed among Today's task rows, and SHALL not count toward the Today limit, as before. When no habit is due or done today, the row SHALL not be shown. While Habits is not decided or off, habits SHALL be ordinary Today rows, as before. The cards SHALL render from the device's rows and tallies only, offline too.

#### Scenario: No habit shown twice
- **WHEN** Habits is on and Read is due today
- **THEN** Read is a card in Today's habits and not a row among Today's tasks

#### Scenario: A weekly habit on another day
- **WHEN** Run repeats `every mon, wed, fri` and today is Tuesday
- **THEN** Run has no card

#### Scenario: Through to Habits
- **WHEN** the user presses "Habits" above the cards
- **THEN** the Habits screen opens

#### Scenario: Kept today
- **WHEN** the user presses the ring on Read's card
- **THEN** Read is checked in with one Undo, its ring fills with a check, its card takes Read's tint and stays there until the day ends, and pressing the ring again takes the check-in back

#### Scenario: An amount on its way
- **WHEN** Water's goal is 8 glasses and 3 are logged today
- **THEN** Water's ring is filled by three eighths, its card reads "3 of 8 glasses", and its ring is named "Add one to Water"

#### Scenario: A laptop
- **WHEN** seven habits are due today and the list is 950 px wide
- **THEN** all seven show as cards in part-of-the-day order, each as wide as its content, the ones that do not fit on the first row on a second row, and there is no "+N" link

#### Scenario: A long title and a weekly count
- **WHEN** "Lift at the gym after work and stretch" is due today, with 1 of its 4 times this week kept, on a wide list
- **THEN** its card is about 16 rem wide, the title wraps to a second line, and the card reads "1 of 4 this week" in full

#### Scenario: Narrow screen
- **WHEN** nine habits are due today on a 360 px screen
- **THEN** the cards stay on one row, the mark above the title, three habits and a "+6" link that opens Habits

#### Scenario: What is left
- **WHEN** eight habits are due today on a 360 px screen, three show as cards, and three of the five folded ones are kept
- **THEN** the link reads "+2"; when the other two are kept, the link is not shown, and taking one check-in back shows "+1" again

#### Scenario: A phone shows one row
- **WHEN** Habits is on and Read and Stretch are due today on a 390 px phone
- **THEN** Today shows one row "Habits" reading "0 of 2" above its tasks, no habit cards, and Read and Stretch are not task rows
