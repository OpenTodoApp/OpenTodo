## MODIFIED Requirements

### Requirement: Habits screen
While Habits is on, the app SHALL offer a **Habits** screen as the home of the sidebar's Habits space (`app-shell` "Sidebar spaces"), opened from the space switch, the space's **Habits** row, `g` then `Shift+H` and the command palette; it SHALL NOT be a destination of the More group nor a promotable destination. It SHALL list every open habit the user can see, grouped by part of the day (Morning, Afternoon, This Evening, then Any time), each as one row with the habit's colour, title, anchor, a thread of the last seven days, its measure and a check button for the current occurrence. A row SHALL keep the title on one line, cut with an ellipsis when it does not fit, with the full title in the tooltip and the accessible name; below 640 px the thread SHALL take a second line under the title while the measure and the button stay on the first. Every row SHALL have a check button: for a habit whose current occurrence is later than today, it SHALL check in that occurrence early, exactly as completing the task does, and its accessible name SHALL name the date. The title SHALL open the habit page. Graduated habits SHALL follow in a folded **Graduated** group. The screen SHALL render from the device's rows only, offline too, and SHALL be reachable and operable with the keyboard alone. With no habit, it SHALL show three starters (such as Drink water, Read 10 minutes, Walk after lunch) that each open **New habit** filled in, and no illustration.

#### Scenario: A morning at a glance
- **WHEN** the user has "Run" (Morning, `every mon, wed, fri`), "Read" (This Evening, `every day`) and a graduated "Floss", and opens Habits on a Wednesday
- **THEN** Morning lists Run with Monday done and Wednesday as today, This Evening lists Read with seven days, and a folded Graduated group lists Floss

#### Scenario: Check in from the screen
- **WHEN** the user presses the check button of Run, or Space on its focused row
- **THEN** the current occurrence is completed exactly as completing the task would, today's day fills in the thread, and one Undo reverts it

#### Scenario: A long title
- **WHEN** a habit is titled "Practise the Bach cello suite in G major, first movement" on a 375 px screen
- **THEN** its row shows one line of title ending in an ellipsis, the measure and the check button beside it, and hovering or focusing the title shows the full title

#### Scenario: Not due today
- **WHEN** Run repeats `every mon, wed, fri` and today is Tuesday
- **THEN** Run's row has a check button named "Check in Run early (Wednesday 12 November)"

#### Scenario: Offline
- **WHEN** the device is offline and the user opens Habits and checks in Read
- **THEN** the screen renders from local rows, the day fills in at once, and the record reaches the other devices on the next sync

#### Scenario: Not in More
- **WHEN** Habits is on and the user opens the sidebar's More group in the Tasks space
- **THEN** More has no Habits entry, and the space switch has a Habits option

#### Scenario: Not while off
- **WHEN** Habits is off and the user opens the Habits address or presses `g` then `Shift+H`
- **THEN** the shortcut does nothing, the space switch has no Habits option, and the address shows that Habits is off with a link to How you work
