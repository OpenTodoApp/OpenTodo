## ADDED Requirements

### Requirement: Last used start view
The start view choices SHALL include "Last used", which opens the device on the last list it showed in the current workspace. A list SHALL be a page of tasks or an overview of lists: a built-in list such as the Inbox, Today or Upcoming, a project, a label, a saved view, a calendar page (opened on today) or the Projects, Labels and Views overviews. A task page, Settings, a new view's query, Help, Notes, Focus, the rituals, search and dialogs SHALL not count, so the list under them stays the last one. The last list SHALL be kept per device and per workspace in local device state, never synced and never written as an operation, so it works offline and has nothing to converge. When the last list no longer exists (a deleted or archived project, a deleted label or saved view, a project no longer shared, an entity now in another workspace) or there is none yet, the Inbox SHALL open without a notice and the choice SHALL stay Last used. Like every start view it SHALL apply only when the app opens at its root; a deep link, a notification tap and a reload of another page SHALL keep their page.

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

#### Scenario: Per workspace
- **WHEN** the user's last list is "Groceries" in Home and "Sprint" in Work, and the app opens while Work is the current workspace
- **THEN** "Sprint" opens; switching to Home and opening the app again opens "Groceries"
