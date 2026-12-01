## ADDED Requirements

### Requirement: Projects that need no next action are not flagged
A project whose "Needs a next action" setting is off (project-organization "Needs a next action setting") SHALL never be stalled and never be listed as without a next action: not in the weekly review's project walk and summary, not in the Monthly look, not in the Loop home's Place move, its count or the Next step card, and not in the weekly email digest. Its tasks SHALL stay actionable under the usual rules and appear in Next, and its health SHALL be unchanged. These SHALL be derived on the device and on the server from synced rows, with no write, and the web app and the server SHALL agree, checked by cases in the shared next-action vectors. A change of the setting on another device SHALL take effect here once it syncs, with no write on this device.

#### Scenario: A family list
- **WHEN** "Family" has the setting off, only Someday tasks, and its oldest open task is two months old with nothing completed since
- **THEN** it is neither stalled nor without a next action in the review, on the Loop home or in the digest

#### Scenario: Its next action is still listed
- **WHEN** "Family" has the setting off and the actionable task "Book the photographer"
- **THEN** Next lists "Book the photographer" under its context as before

#### Scenario: Turned back on elsewhere
- **WHEN** another device turns "Needs a next action" back on for "Family", which syncs
- **THEN** "Family" is listed as without a next action on this device again, with no write here

## MODIFIED Requirements

### Requirement: Next view
The app SHALL offer a Next view at `/next`, reachable from the More group, the command palette, `g` then `Shift+N` and the Loop home, and choosable as a start view and as a promoted sidebar destination. It SHALL list each project's next action, grouped by context label with tasks without a context under "Anywhere", each group under the list group bar with its count, with the project shown on each row and the usual row and list shortcuts. After them, under the group bar "Without a next action" with its count, it SHALL list the projects without a next action with the facts of the Loop home's Place move (open-loops "Place facts and actions") and an "Add next step" button that opens the next-step field in its place; the field closes again when it loses focus empty. Project marks SHALL start on the rows' checkbox edge. One line above the list SHALL say how many next actions it holds and, when some project is without a next action, how many, as a link that opens the first of their fields. The page header SHALL carry no count. Completing a next action SHALL replace it with the project's following next action. The view SHALL work offline.

The empty view, shown only when there is neither a next action nor a project without one, SHALL say why, with one action:
- no working project: "No projects yet." with "Open Projects";
- otherwise: "Nothing to do next." with "Walk your projects".

#### Scenario: Complete and continue
- **WHEN** the user completes "Measure wall" in Next with `c`
- **THEN** "Buy brackets" appears for Garage in its context group

#### Scenario: What the list holds
- **WHEN** five projects have a next action, two of them under `@calls`, and two projects have none
- **THEN** the line above the list reads "5 next actions · 2 projects without one", the `@calls` bar shows 2, the two projects follow under "Without a next action" with "Add next step", and activating "2 projects without one" opens the first one's field with the focus in it

#### Scenario: Only projects without a next action
- **WHEN** two projects exist and neither has a next action
- **THEN** the line reads "0 next actions · 2 projects without one" and both are listed with "Add next step", with no empty state

#### Scenario: No projects
- **WHEN** the user has no project
- **THEN** the empty state reads "No projects yet." and "Open Projects" opens the Projects page

#### Scenario: Empty
- **WHEN** the only project needs no next action and has no open task
- **THEN** the empty state reads "Nothing to do next." and "Walk your projects" opens the review's project walk
