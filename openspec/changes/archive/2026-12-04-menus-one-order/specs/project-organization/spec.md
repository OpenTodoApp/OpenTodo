# Spec Delta

## MODIFIED Requirements

### Requirement: Pin a project
Every project menu (the sidebar row, the project header, the All projects page) SHALL offer "Pin to sidebar", or "Unpin from sidebar" while the project is pinned, with the pin icon (`action-menus` "Stateful items show their state"), that adds the project to, or removes it from, the user's favourites. The project SHALL stay in the Projects tree either way. Pinning SHALL be a change to the user's own preference, never to the project, so members of a shared project do not see each other's pins.

#### Scenario: Pin from the header
- **WHEN** the user opens a project's header menu and chooses "Pin to sidebar"
- **THEN** the project appears in the Favourites group with its count, every menu of that project offers "Unpin from sidebar", and the project is still listed in the tree

#### Scenario: Shared project pinned by one member
- **WHEN** Ada pins a project shared with Bob
- **THEN** Bob's sidebar is unchanged and no project operation is written

### Requirement: The sidebar's project menu
A project's menu in the sidebar, in the Projects tree and in Favourites, SHALL be the project header's menu: the same items for the person's role, with the same handlers, confirmations and dialogs, led by the header's Share button as Share project (Members for a role that only sees the members), which opens the same Share dialog, and with Move up and Move down for the row, where the person may reorder it and the row can go, in their place in the order of every object menu (`action-menus`), after Pin to sidebar. A right-click on a sidebar row that has a menu SHALL open that menu and suppress the browser's own, except in a text field (the inline rename) and over selected text; a right-click raised by touch SHALL be suppressed and left to the touch hold. Archiving or deleting a project from the sidebar SHALL go to the Inbox only when that project's page is open, and leave any other page as it is. The All projects page keeps its own row menu.

#### Scenario: The whole menu from the sidebar
- **WHEN** the owner right-clicks the second of three projects in the sidebar
- **THEN** its menu opens with Share project, then Rename, Appearance… and Pin to sidebar, Move up and Move down, and the header's other items (Move to, Duplicate, Save as template, Fields, Activity, History, Routines, Display mode, Archive, Delete last), and the browser's menu does not appear

#### Scenario: The same role rules
- **WHEN** an editor of a shared project opens its sidebar menu
- **THEN** it offers what the header offers an editor, without Rename, Appearance…, Archive or Delete

#### Scenario: Share from the sidebar
- **WHEN** the owner chooses Share project in a sidebar project's menu
- **THEN** the project's Share dialog opens, as from the header's Share button, and a viewer of a shared project finds Members there instead

#### Scenario: Archive from another page
- **WHEN** the person is in Today and archives a project from its sidebar menu
- **THEN** the project is archived after the confirmation and Today stays on screen

#### Scenario: Rename keeps the field's menu
- **WHEN** the person right-clicks inside the inline rename field of a sidebar project
- **THEN** no app menu opens and the field's own menu appears
