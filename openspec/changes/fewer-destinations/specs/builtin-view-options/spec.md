## ADDED Requirements

### Requirement: First task per project on Anytime
Anytime SHALL offer "First task per project" in its page menu, checked while it is on. On, Anytime SHALL list the next action of every project (`method-views` "Actionable tasks and a project's next action"), grouped by context label with tasks without a context under "Anywhere", each group under the list group bar with its count and each row naming its project, with the list keys and shortcuts. One line above the list SHALL say how many next actions it holds and, when some project is without a next action, how many, as a link that opens the weekly review's project walk. Completing a next action SHALL replace it with the project's following one. Off, Anytime SHALL list its undated tasks as before. The choice SHALL be the address (`/anytime/first` on, `/anytime` off) and SHALL be remembered on the device, never synced, so the sidebar's Anytime opens the choice last made there; it adds no preference field. Everything is derived from local rows, so it works offline and follows changes from other devices as they sync, with no write.

#### Scenario: Turn it on
- **WHEN** the user opens Anytime and chooses First task per project in its menu
- **THEN** the address becomes `/anytime/first`, each project's next action is listed under its context, and the menu shows the choice checked

#### Scenario: Remembered on the device
- **WHEN** the user turned the option on and later chooses Anytime in the sidebar on the same device
- **THEN** Anytime opens with First task per project on, while another device opens Anytime as last chosen there

#### Scenario: Projects without a next action
- **WHEN** five projects have a next action and two projects have none
- **THEN** the line above the list reads "5 next actions · 2 projects without one", and activating "2 projects without one" opens the review's project walk

#### Scenario: Complete and continue
- **WHEN** the user completes "Measure wall" with `c` while First task per project is on
- **THEN** "Buy brackets", the project's following next action, takes its place

#### Scenario: Empty
- **WHEN** the user has no project
- **THEN** the empty state reads "No projects yet." with "Open Projects"
