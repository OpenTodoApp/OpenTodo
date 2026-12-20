## MODIFIED Requirements

### Requirement: The Projects tab as cards
On a phone the Projects tab SHALL show each project as a card with its colour, its name, how many of its tasks are done out of all ("2 of 7"), a progress bar in segments and its next open task. The card of a project whose flow is Area (OpenSpec `project-flow` "Areas") SHALL instead show how many of its tasks are open ("8 open tasks"), counted as the sidebar counts them with its sub-projects included, and no progress bar; with no open task it SHALL show no count. Notes, Habits and Calendar SHALL show as tiles before the projects, each only while its feature is on, so they keep the same place whatever the number of projects; New project SHALL follow the projects. The counts SHALL be the device's own, so they hold offline and converge as the tasks sync.

#### Scenario: A feature off
- **WHEN** the person turns Notes off in Settings → Features and opens Projects
- **THEN** no Notes tile shows

#### Scenario: An area
- **WHEN** "Home" is an area with 92 completed tasks and 8 open ones, two of them in its sub-project "Garden"
- **THEN** its card reads "8 open tasks" with no progress bar, and the sidebar counts 8 for "Home" folded

#### Scenario: Tiles in one place
- **WHEN** the person has two projects on one account and twelve on another and opens Projects on a phone
- **THEN** the Notes, Habits and Calendar tiles are the first row on both, above the first project card

## ADDED Requirements

### Requirement: The add button on Habits
On a phone the Habits page SHALL keep the round add button beside the tab bar, and it SHALL open the New habit form, as the button starts a note on Notes; the page's header SHALL then have no add of its own. A habit's own page SHALL show no add button. Presentation only: the form writes the habit through the usual local operations, offline as well.

#### Scenario: Add from Habits
- **WHEN** the person opens Habits on a phone and taps the round add button
- **THEN** the New habit form opens, and the page header shows no **+**
