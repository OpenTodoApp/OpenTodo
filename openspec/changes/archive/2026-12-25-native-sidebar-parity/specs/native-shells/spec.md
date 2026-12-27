## ADDED Requirements

### Requirement: Workspaces in the native sidebar

With two or more workspaces, the `sidebar` view SHALL begin with a workspaces group titled with the current workspace (or All workspaces), listing All workspaces and the other workspaces. Choosing one SHALL switch the device there as the web switcher does, and the view SHALL follow. A locked encrypted account's view SHALL carry no workspace.

#### Scenario: Switching on a tablet

- **WHEN** native screens are on, the account has the workspaces Personal and Family, the device is in Personal, and the person opens the menu and chooses Family
- **THEN** the device switches to Family, the page moves on as the web switcher would, and the group's title names Family

#### Scenario: One workspace

- **WHEN** the account has one workspace
- **THEN** the native sidebar shows no workspaces group

### Requirement: The native sidebar draws the web's icons

The Android and iOS native sidebars SHALL draw beside each entry the icon the `sidebar` view names, or the entry's colour where it has one, and nothing for an icon they do not know.

#### Scenario: Android tablet

- **WHEN** the native sidebar is open on an Android tablet
- **THEN** Inbox, Today, Upcoming, More's entries and the menu's entries show their icons, and each project shows its colour

### Requirement: A page under the tablet rail

On a tablet the native frame SHALL draw a web page under its side rail to the window's edge and tell the page the rail's room in the `frame` event; the page SHALL keep its content clear of that room. A task's floating panel keeps its own width.

#### Scenario: Board on an iPad

- **WHEN** native screens are on and a project's board shows on a 1024 pt wide iPad
- **THEN** the page's background reaches the window's leading edge under the rail, and the board starts beside the rail
