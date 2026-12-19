## MODIFIED Requirements

### Requirement: Features page
Features SHALL be a section of its own at `/settings/features`, one page without sub-pages, in the App group after General, with the `sliders-horizontal` icon. It SHALL start with an "In this workspace" group holding the current workspace's feature switches (the default workspace's in All workspaces), the same tiles as Settings → Workspaces → Features with the same rules for roles, offline (disabled, under one line saying they need a connection) and the demo, each tile with the one plain line and in the order of the start guide's Add more step, followed by a "What each one does" link to the Help page What else it can do, so that every feature can be found, understood and turned on from this page. It SHALL then list the personal feature switches in two groups: Planning (Habits, Goals, Objectives, Time sectors) and Tasks and notes (Energy levels, Billing, with Billing snippets under it while Billing is on, Unlinked mentions, Formatting button). Each feature row SHALL show the feature's icon, its name, its one-line description ending in a "Learn more" link, in the line's colour, that opens the feature's guide beside the page (screen id `features/<feature>`), and its switch. Each switch SHALL save at once and keep its synced preference and its data, and a feature the workspace has switched off SHALL have no row. How you work in Account → Profile SHALL keep the method choices and the start guide, and SHALL link to this section with one row. The section SHALL open and save offline.

#### Scenario: Workspace switches first
- **WHEN** a new account opens `/settings/features`
- **THEN** the first group, In this workspace, shows the eight feature tiles, Notes first, each with its line, with Calendar on and the others off, then What each one does, before Planning and Tasks and notes

#### Scenario: Rows in order
- **WHEN** the user opens `/settings/features`
- **THEN** the Planning group lists Habits, Goals, Objectives and Time sectors, and the Tasks and notes group lists Energy levels, Billing (with Billing snippets under it while Billing is on), Unlinked mentions and Formatting button, in that order

#### Scenario: A feature row
- **WHEN** the user looks at the Habits row
- **THEN** it shows the Habits icon, the name Habits, its one line ending in "Learn more", and a switch named Habits

#### Scenario: Learn more
- **WHEN** the user activates Learn more on the Time sectors row
- **THEN** the Time sectors guide opens beside the page, and the page stays as it was

#### Scenario: In the section list
- **WHEN** a user opens Settings on a 1280 px wide screen
- **THEN** the pane and the Settings home's App card list Features right after General

#### Scenario: Habits switch on the Features page
- **WHEN** the user turns Habits on at Features
- **THEN** the synced `habits` preference becomes `on`, and the Habits screen is offered as the habits capability specifies

#### Scenario: How you work after the move
- **WHEN** the user opens How you work in Account → Profile
- **THEN** the three method choices, the daily focus style, the bento order and the start guide are shown, no feature switch is shown, and one row links to Features

#### Scenario: Old anchor
- **WHEN** a user opens `/settings/account/profile#habits`
- **THEN** the Features section opens with the Habits row in view

#### Scenario: Offline switch
- **WHEN** the device is offline and the user turns Time sectors on at Features
- **THEN** the switch shows On at once, and the preference reaches the other devices on the next sync
