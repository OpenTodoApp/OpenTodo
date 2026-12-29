# Spec Delta

## ADDED Requirements

### Requirement: Habit-linked goal trackers in Habits overview
While both Habits and Goals are on and at least one open goal links to a habit, the Habits screen SHALL display a compact tracker strip for those habit-linked goals (title, progress and on-pace indicator, opening the goal's page), computed locally and offline. When no open goal links to a habit, or when Goals is off, no tracker strip SHALL appear on the Habits screen.

#### Scenario: Habit-linked goals shown in Habits overview
- **WHEN** Habits and Goals are both on and an open goal links to a habit
- **THEN** the Habits screen shows a compact tracker for that goal that navigates to the goal's page

#### Scenario: No habit-linked goals or Goals off
- **WHEN** Goals is off, or no open goal links to any habit
- **THEN** the Habits screen shows no goal tracker strip

## MODIFIED Requirements

### Requirement: Habits screen
While Habits is on, the app SHALL offer a **Habits** screen as the home of the sidebar's Habits space (`app-shell` "Sidebar spaces"), opened from the space switch, the space's **Habits** row, `g` then `Shift+H` and the command palette; it SHALL NOT be a destination of the More group nor a promotable destination. It SHALL list every open habit the user can see, grouped by part of the day (Morning, Afternoon, This Evening, then Any time), each as one row with the habit's colour, title, anchor, a thread of the last seven days, its measure and a check button for the current occurrence. A row SHALL keep the title on one line, cut with an ellipsis when it does not fit, with the full title in the tooltip and the accessible name; below 640 px the thread SHALL take a second line under the title while the measure and the button stay on the first. Every row SHALL have a check button: for a habit whose current occurrence is later than today, it SHALL check in that occurrence early, exactly as completing the task does, and its accessible name SHALL name the date. The title SHALL open the habit page. Graduated habits SHALL follow in a folded **Graduated** group. The screen SHALL render from the device's rows only, offline too, and SHALL be reachable and operable with the keyboard alone. With no habit, it SHALL show a gallery of six starters (each with an icon, a title and a short cadence, such as Drink water, Read 10 minutes, Walk after lunch) that each open **New habit** filled in, a **Create custom** action that opens an empty **New habit**, and no illustration.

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

#### Scenario: Starters on an empty Habits screen
- **WHEN** the user has no habit and opens Habits
- **THEN** six starter cards are shown, choosing "Drink water" opens New habit with the title "Drink water" filled in, and "Create custom" opens an empty New habit

### Requirement: New habit and Make it a habit
While Habits is on, **New habit** on the Habits screen and in the command palette, and **Make it a habit** in a task's menu and its page, and **Edit** on a habit's page SHALL open one form in a side sheet with the title, how often (Every day, Specific days of the week, times per week, times per month, or any calendar rule typed as in the repeat editor), the tiny version, the routine trigger, the part of the day and the colour, and create or change the task in one batch of operations with one Undo. The primary action SHALL stay in the sheet's footer. For a daily habit the form SHALL offer an optional daily target with its unit; an amount step SHALL appear on its own row only once a target is entered. The part of the day SHALL be chosen from four labelled tiles (Morning, Afternoon, Evening, Any time). The Tiny version and Routine trigger labels SHALL each have a "?" control that shows a one-line explanation in a tooltip on hover and on keyboard focus. The form SHALL show no other task field and SHALL offer no example text to tap; its fields SHALL carry placeholders only. A new habit SHALL have no project unless one is chosen. **Make it a habit** on a task with a calendar rule SHALL keep that rule; on a task without one it SHALL propose `every day`; a task with a rule and no due date SHALL get its first date from the rule; on a task with a completion-relative rule it SHALL ask for a calendar rule first. Everything SHALL work offline and converge as ordinary field operations.

#### Scenario: Create in one step
- **WHEN** the user chooses New habit, types "Read", picks Every day, the tiny version "One page", the routine trigger "After dinner" and This Evening, and confirms
- **THEN** one task "Read" with `every day`, `habit` true, that tiny version, anchor and part of the day exists, and it is listed under This Evening

#### Scenario: From a one-off task
- **WHEN** the user chooses Make it a habit on "Stretch", which has no rule
- **THEN** the form proposes Every day, and confirming sets the rule and the flag in one Undo

#### Scenario: What tiny means
- **WHEN** the user focuses the "?" after Minimum on hard days (tiny version)
- **THEN** a tooltip reads "A 2-minute fallback that still counts and keeps your streak alive when energy is low."

#### Scenario: Daily target step appears with a target
- **WHEN** the user leaves the daily target empty
- **THEN** no step field is shown, and once the user enters a target such as 8 glasses, the step field appears on its own row, labelled "Each check-in adds", with no second input beside the unit

#### Scenario: From a completion-relative task
- **WHEN** the user chooses Make it a habit on "Water the plants" with `every 3 days after completion`
- **THEN** the form asks for a calendar rule and writes nothing until one is chosen
</contents>
