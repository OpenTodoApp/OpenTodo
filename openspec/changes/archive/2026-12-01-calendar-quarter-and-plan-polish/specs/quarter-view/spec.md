## MODIFIED Requirements

### Requirement: Three months at a glance
Each of the quarter's three months SHALL be one month grid in the Month view's shape: the short weekday names, a bordered cell per day with its number at the top start, today marked like Month's today, and the days of other months left empty. On a wide screen the three months SHALL stand side by side with the same number of weeks, and their weeks SHALL stretch to fill the page's height. A day SHALL show its first three planned things (tasks before projected occurrences), each as a mark in its Colour by hue, with a projected occurrence told apart from a task without colour, and, where the cell is wide enough, with its title. More than three things SHALL be shown as `+N`. The things counted SHALL be the ones the Year counts, over the quarter's dates only, and the day SHALL carry the Year's over-capacity dot and event ring. Hovering or focusing a day SHALL show its count and up to three titles. Choosing a day SHALL open it in Day and choosing a month's name SHALL open that month in Month. Quarter SHALL be read-only: it SHALL NOT offer task editing, dragging or a capacity bar. On a narrow screen each month SHALL be one touch target opening Month instead of individual day cells. The marks SHALL be computed from local rows only, so two devices holding the same synced tasks draw the same marks, offline or online.

#### Scenario: A day's density
- **WHEN** 12 November 2026 holds two tasks of a blue project and the weekly "Water the plants" projects an occurrence onto it, and the user views Q4 2026
- **THEN** the 12 November cell shows two solid blue marks and one dashed mark, a day in October with nothing planned shows none, and the cell is announced as "12 November, 3 tasks"

#### Scenario: More than three
- **WHEN** 1 December holds seven planned things
- **THEN** its cell shows three marks and `+4`, and its tip names the first three titles and "+4 more"

#### Scenario: Filling the page
- **WHEN** Q4 2026 is opened at 1280 × 800 px
- **THEN** October, November and December stand side by side, each with the same number of weeks, and the weeks reach the bottom of the page instead of leaving it empty

#### Scenario: Wide cells show titles
- **WHEN** the window is wide enough that a day cell is more than about 72 px across
- **THEN** each mark shows its title on one line, cut with an ellipsis, in Month's chip style

#### Scenario: Drill down
- **WHEN** the user chooses the 12 November cell and then the "December" heading
- **THEN** Day opens on 12 November 2026 and Month opens on December 2026

#### Scenario: Quarter is read-only
- **WHEN** the user presses Enter on a task's day in Quarter
- **THEN** the Day view of that day opens; no task is moved, completed or edited from Quarter
