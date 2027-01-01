## MODIFIED Requirements

### Requirement: First task per project on Anytime
Anytime SHALL offer "First task per project" in its page menu, checked while it is on. On, Anytime SHALL list the next action of every project (`method-views` "Actionable tasks and a project's next action"), grouped by context label with tasks without a context under "Anywhere", each group under the list group bar with its count and each row naming its project, with the list keys and shortcuts. Both modes SHALL share Anytime's header (its title, with no icon, and its menu) and its quick add. When some project is without a next action, one line above the list SHALL say how many, as a link; activating it SHALL list those projects after the next actions under "Without a next action", each with its name, an "Add next step" field that adds the project's next action (or chooses one of its open tasks) and its menu, and SHALL move the focus to the first project's field. A project leaves that list once it has a next action. Completing a next action SHALL replace it with the project's following one. A project kept out of Anytime (`project-organization` "Keep a project out of Anytime") SHALL have no row here: neither its next action nor, when it has none, the project itself in that line and list. Off, Anytime SHALL list its undated tasks as before. The choice SHALL be the address (`/anytime/first` on, `/anytime` off) and SHALL be remembered on the device, never synced, so the sidebar's Anytime opens the choice last made there; it adds no preference field. Everything is derived from local rows, so it works offline and follows changes from other devices as they sync, with no write.

#### Scenario: Turn it on
- **WHEN** the user opens Anytime and chooses First task per project in its menu
- **THEN** the address becomes `/anytime/first`, each project's next action is listed under its context, and the menu shows the choice checked

#### Scenario: Remembered on the device
- **WHEN** the user turned the option on and later chooses Anytime in the sidebar on the same device
- **THEN** Anytime opens with First task per project on, while another device opens Anytime as last chosen there

#### Scenario: Projects without a next action
- **WHEN** five projects have a next action and two projects have none
- **THEN** the line above the list reads "2 projects without a next action", and activating it lists the two projects under "Without a next action" with the focus in the first one's next-step field

#### Scenario: Add a next step from the list
- **WHEN** the user types "Buy seeds" in Garden's next-step field and presses Enter
- **THEN** "Buy seeds" is added to Garden as one op, Garden leaves the list, and the task is listed among the next actions

#### Scenario: One header in both modes
- **WHEN** the user turns First task per project on
- **THEN** the title stays "Anytime" with no icon, and the quick add stays under it

#### Scenario: Complete and continue
- **WHEN** the user completes "Measure wall" with `c` while First task per project is on
- **THEN** "Buy brackets", the project's following next action, takes its place

#### Scenario: Empty
- **WHEN** the user has no project
- **THEN** the empty state reads "No projects yet." with "Open Projects"

#### Scenario: A project kept out of Anytime
- **WHEN** "Shopping" is out of Anytime and First task per project is on
- **THEN** neither its first task nor "Shopping" itself is listed or counted, and the weekly review treats the project as before
