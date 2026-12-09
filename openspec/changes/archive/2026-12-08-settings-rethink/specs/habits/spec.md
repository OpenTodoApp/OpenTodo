# Spec Delta

## MODIFIED Requirements

### Requirement: Habits switch
Each user SHALL have the preference `habits`, an additive user_prefs field: empty means not decided, `on` means on, `off` means off, and a client SHALL keep any other value unchanged and read it as not decided. It SHALL be written as an operation, synced to that user's devices only, editable offline and converging by last-writer-wins. Settings → General → Features SHALL show **Habits** as a switch. A user whose preference is not decided and who holds at least one open habit SHALL be treated as on without anything being written.

While not decided, the app SHALL show no Habits screen, strip or **New habit**, and SHALL keep the **Track as a habit** switch in the repeat editor and the switch on Features. Turning on **Track as a habit**, or the switch, SHALL write `on`, and the app SHALL say once, in place, that Habits is on, where to find it and where to turn it off.

While off, the app SHALL show no habit control anywhere: no Habits screen or destination, no Today strip, no **New habit**, no **Make it a habit**, no **Track as a habit**, no streak chip and no habit section in the task page. A habit SHALL then read as a plain repeating task. Turning the switch off SHALL write no operation on any task; completing or skipping a habit while off SHALL keep writing its occurrence records as before, so turning it on again shows an unbroken history. Habits SHALL stay in the export, REST, the CLI and MCP whatever the switch says.

#### Scenario: A new account sees nothing
- **WHEN** a user who has never had a habit opens Today, the sidebar and a task's menu
- **THEN** nothing about habits is shown, and the repeat editor of a task with `every day` offers **Track as a habit**

#### Scenario: Turned on by using it
- **WHEN** that user turns on **Track as a habit** on "Run" with `every day`
- **THEN** `habits` becomes `on`, a single message says Habits is on with a link to the Habits screen and to Features, and the Today strip appears

#### Scenario: An existing habit keeps everything
- **WHEN** a user upgrades with one habit and an empty preference
- **THEN** they see the Habits screen, the strip and the chip, and no operation is written

#### Scenario: Off means off
- **WHEN** a user with three habits turns the switch off
- **THEN** no screen, strip, chip, menu item or switch about habits is shown anywhere, the three tasks show as repeating tasks, and no operation is written on them

#### Scenario: History keeps going while off
- **WHEN** Habits is off, the user completes "Run" on three days, and turns Habits on again
- **THEN** the three days show as done in its thread and grid, and the streak counts them

#### Scenario: Switched on two offline devices
- **WHEN** device A turns Habits off and device B turns it on, both offline, and both sync
- **THEN** both show the state written with the greater timestamp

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
- **THEN** the shortcut does nothing, the space switch has no Habits option, and the address shows that Habits is off with a link to Features
