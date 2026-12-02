# quarter-view Specification

## Purpose
The calendar's Quarter mode: the three months of a calendar quarter as compact grids with how busy each day is, between Month and Plan in the range switch, read-only, offline and remembered per device like the other modes.

## Requirements

### Requirement: Quarter mode
The client SHALL provide a Quarter mode of the Calendar destination, inserted between Month and Plan in the `Day | Week | Month | Quarter | Plan | Year` range switch and reachable from `/quarter[/YYYY-MM-DD]`, from `g` then `q`, from the command palette and from the sidebar's Calendar item when Quarter was the last mode used on the device. Below 768 px, where the range switch is one menu named after the current view, Quarter SHALL be one of its items. It SHALL show the three calendar months of the quarter containing the anchor date (January–March, April–June, July–September or October–December; today when the address carries no date), titled `Q<n> <year>`. Switching to or from Quarter SHALL keep the anchor date, as the other modes do. The view SHALL render from local data and work offline.

#### Scenario: Open a quarter
- **WHEN** the user is on 18 November 2026 in Month and chooses Quarter
- **THEN** the Quarter view opens with October, November and December 2026, titled "Q4 2026", and the focused day stays the 18th

#### Scenario: On a phone
- **WHEN** the Calendar is opened at a width below 768 px and the user opens the view menu
- **THEN** it lists Day, Week, Month, Quarter, Plan and Year, and the header keeps its one row beside Previous, Today and Next

#### Scenario: Quarter boundary
- **WHEN** the address is `/quarter/2027-01-31`
- **THEN** the view shows January, February and March 2027, titled "Q1 2027", even though the anchor is near the end of January

#### Scenario: Reached by keyboard and remembered
- **WHEN** the user presses `g` then `q` and later opens `/calendar` on the same device
- **THEN** Quarter opens both times, while another device signed into the same account still opens its own last-used mode

#### Scenario: Offline
- **WHEN** the installed app is offline and the user opens `/quarter`
- **THEN** the three months render from local tasks, projects and calendar feeds, with no network request required

### Requirement: Three months at a glance
Each of the quarter's three months SHALL be one month grid in the Month view's shape: the short weekday names, a bordered cell per day with its number at the top start, today marked like Month's today, and the days of other months left empty. From a content width of about 576 px the three months SHALL stand side by side with the same number of weeks, with compact cells below about 768 px, and their weeks SHALL stretch to fill the page's height. Where the months are stacked (a phone), the view SHALL open scrolled to the anchor's month. A day SHALL show its first three planned things (tasks before projected occurrences), each as a mark in its Colour by hue, with a projected occurrence told apart from a task without colour, and, where the cell is wide enough, with its title. More than three things SHALL be shown as `+N`. The things counted SHALL be the ones the Year counts, over the quarter's dates only, and the day SHALL carry the Year's over-capacity dot and event ring. Hovering or focusing a day SHALL show its count and up to three titles. Choosing a day SHALL open it in Day and choosing a month's name SHALL open that month in Month. Quarter SHALL be read-only: it SHALL NOT offer task editing, dragging or a capacity bar. On a narrow screen each month SHALL be one touch target opening Month instead of individual day cells. The marks SHALL be computed from local rows only, so two devices holding the same synced tasks draw the same marks, offline or online.

#### Scenario: A day's density
- **WHEN** 12 November 2026 holds two tasks of a blue project and the weekly "Water the plants" projects an occurrence onto it, and the user views Q4 2026
- **THEN** the 12 November cell shows two solid blue marks and one dashed mark, a day in October with nothing planned shows none, and the cell is announced as "November 12, 3 tasks" (the date in the device's language and order)

#### Scenario: More than three
- **WHEN** 1 December holds seven planned things
- **THEN** its cell shows three marks and `+4`, and its tip names the first three titles and "+4 more"

#### Scenario: Filling the page
- **WHEN** Q4 2026 is opened at 1280 × 800 px, or at 1024 px with the sidebar open
- **THEN** October, November and December stand side by side, each with the same number of weeks, and the weeks reach the bottom of the page instead of leaving it empty

#### Scenario: Stacked on a phone
- **WHEN** Q4 2026 is opened on 1 December at 390 px
- **THEN** the months are stacked and the page opens scrolled to December

#### Scenario: Wide cells show titles
- **WHEN** a day cell is more than about 64 px across (its marks have 3.5 rem), as at 1920 px with the sidebar open
- **THEN** each mark shows its title on one line, cut with an ellipsis, in Month's chip style

#### Scenario: Drill down
- **WHEN** the user chooses the 12 November cell and then the "December" heading
- **THEN** Day opens on 12 November 2026 and Month opens on December 2026

#### Scenario: Quarter is read-only
- **WHEN** the user presses Enter on a task's day in Quarter
- **THEN** the Day view of that day opens; no task is moved, completed or edited from Quarter

### Requirement: Quarter navigation and keyboard
Quarter SHALL have the Year's keyboard grid: arrows move the focused day a day or a week, Page Up and Page Down move a month, Home and End move to the first or last day of the focused month, Enter opens the focused day in Day, `[` and `]` step one quarter back or forward keeping the day, `t` returns to today and Escape returns focus to the page header. Every action SHALL be reachable without a pointer, and the calendar shortcut section SHALL name Quarter among the calendar views.

#### Scenario: Step a quarter
- **WHEN** the user views Q4 2026 with 18 November focused and presses `]`, then `[`
- **THEN** Q1 2027 opens with 18 February focused, and `[` brings back Q4 2026 with 18 November focused

#### Scenario: No shortcut conflicts
- **WHEN** the shortcut registry is validated
- **THEN** `g q` is bound only to `go.quarter`, every `quarter.*` view entry names `quarter` in `VIEW_SCOPES`, and `q` still quick-adds a task in the list and calendar views that use it

### Requirement: Quarter is device-local
The last-used calendar mode SHALL stay in device storage, never be written as an op and never be synced. Quarter SHALL read the same local rows as the other calendar views, so two devices with the same synced tasks and the same anchor SHALL draw identical quarters while offline or online; a device whose stored mode is unknown SHALL fall back to Day.

#### Scenario: Same rows, same quarter
- **WHEN** two devices hold the same tasks and open `/quarter/2026-11-18`, one offline and one online
- **THEN** both show the same three months with the same density marks

#### Scenario: Unknown stored mode
- **WHEN** device storage holds a mode this client does not recognise
- **THEN** `/calendar` opens Day rather than failing, and `/quarter` still works
