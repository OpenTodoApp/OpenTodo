## MODIFIED Requirements

### Requirement: Period choice on a phone
At every width the Statistics screen SHALL keep its period choice in the header's one row: one button that shows the chosen period's name and opens today, this week, this month, this quarter, this year and last week as a menu, the chosen one announced as checked, then the screen's menu and Help. Below 768 px the button and the menu SHALL be the shell's bar's actions. There SHALL be no second header row and no grey well around the figures: the tiles and panels sit on the page. The period button's accessible name SHALL contain the period it shows, it SHALL be the first focusable control of the page after the heading, and its menu SHALL follow the menu keyboard model (arrow keys, Enter, Escape returning focus to the button). Choosing a period SHALL update the dashboard and be remembered on the device as before. Both controls SHALL be at least 44 × 44 px on a touch screen, and the header SHALL stay one row at 360 px in every interface language. The row is device chrome: it reads and writes no task data, sends nothing, and works offline like the rest of the screen; there is nothing to converge.

#### Scenario: A small phone
- **WHEN** Statistics is opened on a 360 px touch screen with this week chosen
- **THEN** the bar shows a button reading "This week" and the menu button, and the tiles start directly under the title

#### Scenario: Choose a period by tap
- **WHEN** the user taps "This week" and chooses This quarter
- **THEN** the button reads "This quarter", the tiles and panels show the quarter, and opening the menu again shows This quarter checked

#### Scenario: Choose a period by keyboard
- **WHEN** the user focuses the period button with this week chosen and presses Enter, which opens the menu on its first item, Today, then ArrowDown twice and Enter
- **THEN** This month is chosen and focus is back on the period button

#### Scenario: Today first
- **WHEN** the user opens the period menu
- **THEN** Today is its first item, before This week

#### Scenario: Longer words
- **WHEN** Statistics is opened at 360 px in German or Italian
- **THEN** the period button and the menu button share one row and the page does not scroll sideways

#### Scenario: Wider screens
- **WHEN** Statistics is opened on a 1280 px screen in English
- **THEN** the header is one row: the title, the period button, the menu and Help, and the tiles sit on the page without a well

#### Scenario: A header without room for six
- **WHEN** Statistics is opened on a 768 px screen in French
- **THEN** the header shows the period button with the menu, on one row, and no period name is cut
