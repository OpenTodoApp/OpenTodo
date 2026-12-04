## REMOVED Requirements

### Requirement: Next view
**Reason**: Next was a second list of undated, actionable work beside Anytime. It is now Anytime's display option First task per project (`builtin-view-options` "First task per project on Anytime"), which lists the same next actions by context, so "next action" has one place and one name.
**Migration**: `/next` opens `/anytime/first`; a start view or Last used list of Next opens Anytime; a stored promotion of `next` is ignored and kept. The projects without a next action are one link on that page to the weekly review's project walk, where each gets its next step; the "Without a next action" group and its fields are gone.

## MODIFIED Requirements

### Requirement: Projects without a next action
A project SHALL be without a next action for a user when it is live and unarchived, the user may edit its tasks, and it has no actionable task, no waiting task and no deferred task. The weekly review, the count on Anytime's next actions and the weekly email digest SHALL use this one definition. The web app and the server SHALL be checked against one shared set of test vectors.

#### Scenario: Only Someday tasks
- **WHEN** project "Learn Italian" has two open tasks, both parked in Someday
- **THEN** it is listed as without a next action

#### Scenario: Only a deferred task
- **WHEN** project "Passport" has one open task that starts next March
- **THEN** it is not listed as without a next action

#### Scenario: Digest and app agree
- **WHEN** the digest is built for a user on their review day
- **THEN** its "projects without a next action" are the same projects the review shows on any of that user's synced devices

### Requirement: Stalled projects
A project SHALL be stalled for a user when it has at least one open live task, no task in it was completed in the last 21 days, and its oldest open task was created more than 21 days ago. Stalled SHALL be computed on the device, never stored, and shown as a marker on the project in the review's project walk.

#### Scenario: Stalled
- **WHEN** project Taxes has open tasks created in August and no completion since September 1, and today is October 18
- **THEN** Taxes is marked stalled

#### Scenario: New project
- **WHEN** a project's tasks were all created 5 days ago and none is completed
- **THEN** it is not stalled

### Requirement: Waiting view
The app SHALL offer a Waiting view at `/waiting`, a built-in view on the Views page (`custom-views` "Built-in views"), pinnable to the Favourites group, reachable from the command palette and `g` then `Shift+W`, and choosable as a start view. It SHALL NOT be a sidebar or More destination of its own. It SHALL list every live open task that the user can see and that is blocked by an open task or assigned to someone other than the user. Tasks SHALL be grouped by assignee name, then "Blocked by another task". Each row SHALL show its project and, for blocked tasks, the first open blocker. The view SHALL work offline and reflect remote changes live.

#### Scenario: Delegated in triage
- **WHEN** the user delegates "Fix the tap" to Ana from inbox triage
- **THEN** "Fix the tap" is listed in Waiting under Ana

#### Scenario: Blocker done
- **WHEN** a task's only blocker is completed on another device and the change syncs
- **THEN** the task leaves Waiting and becomes actionable

#### Scenario: Nothing waiting
- **WHEN** nothing is delegated or blocked
- **THEN** Waiting says "Nothing is waiting on anyone." with "Open Anytime"

### Requirement: Areas are never without a next action
A project whose flow is Area (project-flow "Areas") SHALL never be listed as without a next action: not in the weekly review's project walk and summary, not in the count on Anytime's next actions and not in the weekly email digest. Its tasks SHALL still be actionable and appear among Anytime's next actions under the same rules as a parallel project's, and it SHALL still be marked stalled under the stalled rule. The web app and the server SHALL agree, checked by cases in the shared next-action vectors.

#### Scenario: Empty area
- **WHEN** the area "Finances" has only completed tasks
- **THEN** it is not listed as without a next action in the review, on Anytime or in the digest

#### Scenario: Area turned back into a project
- **WHEN** the user sets "Finances" to Parallel on another device and this device syncs
- **THEN** "Finances" is listed as without a next action again, with no write on this device

### Requirement: Maintenance projects are not flagged
A project in maintenance (project-organization "Maintenance status") SHALL never be stalled and never be listed as without a next action: not in the weekly review's project walk and summary, not in the count on Anytime's next actions and not in the weekly email digest. Its tasks SHALL stay actionable under the usual rules and appear among Anytime's next actions. These SHALL be derived on the device and on the server from synced rows, with no write, and the web app and the server SHALL agree, checked by cases in the shared next-action vectors.

#### Scenario: Low-burn project without a next step
- **WHEN** "Garden" is in maintenance, has only Someday tasks and its oldest open task is two months old
- **THEN** it is neither stalled nor without a next action in the review, on Anytime or in the digest

#### Scenario: Next action still listed
- **WHEN** "Garden" is in maintenance and has the actionable task "Water roses"
- **THEN** Anytime with First task per project lists "Water roses" under its context as before

### Requirement: Projects that need no next action are not flagged
A project whose "Needs a next action" setting is off (project-organization "Needs a next action setting") SHALL never be stalled and never be listed as without a next action: not in the weekly review's project walk and summary, not in the Monthly look, not in the count on Anytime's next actions, and not in the weekly email digest. Its tasks SHALL stay actionable under the usual rules and appear among Anytime's next actions, and its health SHALL be unchanged. These SHALL be derived on the device and on the server from synced rows, with no write, and the web app and the server SHALL agree, checked by cases in the shared next-action vectors. A change of the setting on another device SHALL take effect here once it syncs, with no write on this device.

#### Scenario: A family list
- **WHEN** "Family" has the setting off, only Someday tasks, and its oldest open task is two months old with nothing completed since
- **THEN** it is neither stalled nor without a next action in the review, on Anytime or in the digest

#### Scenario: Its next action is still listed
- **WHEN** "Family" has the setting off and the actionable task "Book the photographer"
- **THEN** Anytime with First task per project lists "Book the photographer" under its context as before

#### Scenario: Turned back on elsewhere
- **WHEN** another device turns "Needs a next action" back on for "Family", which syncs
- **THEN** "Family" is listed as without a next action on this device again, with no write here
