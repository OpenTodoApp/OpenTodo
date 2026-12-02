## ADDED Requirements

### Requirement: Last used start view
The start view choices SHALL include "Last used", first and outside the groups of choices, which opens the device on the last list it showed. A list SHALL be a page of tasks or an overview of lists: a built-in list such as the Inbox, Today or Upcoming, a project, a label, a saved view, a calendar page (opened on today) or the Projects, Labels and Views overviews. A task page, Settings, a new view's query, Help, Notes, Focus, the rituals, search and dialogs SHALL not count, so the list under them stays the last one. The device SHALL keep one last list in local device state, never synced and never written as an operation, so it works offline and has nothing to converge, and SHALL record it only while Last used is its start view. When the app opens, the last list SHALL be checked against the current workspace: when it no longer exists (a deleted or archived project, a deleted label or saved view, a project no longer shared), belongs to another workspace, is a page of a feature the workspace switched off (the Calendar), or there is none yet, the Inbox SHALL open without a notice and the choice SHALL stay Last used. Like every start view it SHALL apply only when the app opens at its root; a deep link, a notification tap and a reload of another page SHALL keep their page.

#### Scenario: The last list reopens
- **WHEN** the start view is Last used, the user adds items to the "Groceries" project, closes the app and opens it again
- **THEN** "Groceries" opens

#### Scenario: A task page reopens its list
- **WHEN** the user opens a task from the "Packing" project, then Settings, and the app is closed there and opened again
- **THEN** "Packing" opens, not the task page or Settings

#### Scenario: A deleted project falls back
- **WHEN** the last list is a project that was deleted on another device, and this device syncs and opens again
- **THEN** the Inbox opens with no notice, and the start view is still Last used

#### Scenario: A deep link wins
- **WHEN** the start view is Last used and the app opens from a notification or a link to a task or another page
- **THEN** that task or page opens, not the last list

#### Scenario: A list of another workspace falls back
- **WHEN** the last list is the "Sprint" project in Work, and the app opens while Home is the current workspace
- **THEN** the Inbox opens with no notice

#### Scenario: Nothing recorded without Last used
- **WHEN** the start view is Today and the user opens projects and lists
- **THEN** nothing is written for the last list
