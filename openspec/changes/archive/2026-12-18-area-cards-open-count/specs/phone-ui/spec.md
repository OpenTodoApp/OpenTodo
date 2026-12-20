## MODIFIED Requirements

### Requirement: The Projects tab as cards
On a phone the Projects tab SHALL show each project as a card with its colour, its name, how many of its tasks are done out of all ("2 of 7"), a progress bar in segments and its next open task. The card of a project whose flow is Area (OpenSpec `project-flow` "Areas") SHALL instead show how many of its tasks are open ("8 open tasks"), counted as the sidebar counts them with its sub-projects included, and no progress bar; with no open task it SHALL show no count. Notes, Habits and Calendar SHALL show as tiles after the projects, each only while its feature is on, followed by New project. The counts SHALL be the device's own, so they hold offline and converge as the tasks sync.

#### Scenario: A feature off
- **WHEN** the person turns Notes off in Settings → Features and opens Projects
- **THEN** no Notes tile shows

#### Scenario: An area
- **WHEN** "Home" is an area with 92 completed tasks and 8 open ones, two of them in its sub-project "Garden"
- **THEN** its card reads "8 open tasks" with no progress bar, and the sidebar counts 8 for "Home" folded
