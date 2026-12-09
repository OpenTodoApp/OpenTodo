## ADDED Requirements

### Requirement: Native lists offer what the phone's lists offer
With Native screens on, the native lists on Android SHALL offer:
- the Inbox's Process while the Inbox holds tasks;
- a chevron that folds and opens a row's subtasks, where the list nests them;
- a project's dot and its header line (progress, members, Read-only, In maintenance);
- a "+" on each section the person can add to, opening the native quick-add sheet for that section;
- Display options in the header's menu;
- a project's other layouts in its menu.

The words, the folds and what each does SHALL come from the web app.

#### Scenario: Process from the native Inbox
- **WHEN** the native Inbox holds three tasks and the person taps Process
- **THEN** triage opens, as it does from the web Inbox

#### Scenario: A fold both lists share
- **WHEN** the person folds a parent's subtasks in a native project list and then opens the same project with Native screens off
- **THEN** the web list shows the parent folded

#### Scenario: Add to a section
- **WHEN** the person taps "+" on the section "Errands" of the native project "Home" and adds "Buy stamps"
- **THEN** "Buy stamps" is in "Home", in "Errands"

#### Scenario: Another layout
- **WHEN** the person chooses Board from a native project's menu
- **THEN** the project's board shows, and the web project page shows it as a board too

### Requirement: Tab names share one size
At any font size the native tab bar on Android SHALL draw all tab names at one size: the largest at which every name fits its tab on one line, and no larger than the bar's cap.

#### Scenario: 200% font
- **WHEN** the system font is at 200%
- **THEN** "Inbox", "Today", "Upcoming" and "Search" are drawn at the same size, each on one line

### Requirement: The native quick-add sheet tints and suggests as the web sheet
The native quick-add sheet SHALL:
- tint each recognised part of the line in its chip's colour;
- offer dashed Project and Label chips while the line names neither, each opening its tool.

A keystroke SHALL redraw the field once, and the preview that follows it SHALL redraw the field once more.

#### Scenario: Colours per kind
- **WHEN** the person types "Call Sam tomorrow p1 #Home"
- **THEN** "tomorrow", "p1" and "#Home" are tinted in the colours of their date, priority and project chips

#### Scenario: A dashed Project chip
- **WHEN** the line is "Call Sam" and the person taps the dashed Project chip
- **THEN** the project menu opens, and choosing "Home" puts its token in the line
