## MODIFIED Requirements

### Requirement: Features page
Features SHALL be a section of its own at `/settings/features`, in the How you work group after Tasks, with the `sliders-horizontal` icon; its first page, All features at `/settings/features/all`, SHALL list every switchable feature once, as setting rows, in three groups: Planning (Calendar, Routines, Reviews, Objectives while Reviews is on, Goals, Time sectors), Work (Focus, Time tracking, Energy levels, Billing, with Billing snippets under it while Billing is on, Locations, Sharing, and Desk for the server owner) and Notes and habits (Notes, Habits, Unlinked mentions, Formatting button). Each feature row SHALL show the feature's icon, its name, its one-line description ending in a "Learn more" link, in the line's colour, that opens the feature's guide beside the page (screen id `features/<feature>`), and its switch. The rows of the workspace features (Notes, Calendar, Routines, Reviews, Focus, Time tracking, Locations, Sharing) SHALL show and write the current workspace's switch (the default workspace's in All workspaces), with the workspace rules: only the owner and admins change it, online and not on the demo; a row the user cannot change SHALL have its switch disabled and say "Set by the workspace owner", and while offline one line at the top SHALL say that turning those on needs a connection. The Habits row SHALL be on when the workspace allows Habits and the user's Habits preference is on; turning it on SHALL also turn the workspace's Habits switch on when it was off, for the owner and admins online, and turning it off SHALL change only the user's preference. The Desk row SHALL be shown only to the server owner, with the "This server" badge, its line's Learn more opening the Service desk guide (screen id `features/desk`), and a switch that reads and writes the owner switch `desks.enabled`; it SHALL be disabled until the switch has been read, while offline and on the demo, and a refused change SHALL put the switch back and say why. The other switches SHALL save the user's synced preference at once, offline included, and keep its data. How you work in Account → Profile SHALL keep the method choices and the start guide, and SHALL link to this section with one row. The section SHALL open offline.

#### Scenario: Workspace switches first
- **WHEN** a new account opens `/settings/features`
- **THEN** the workspace switches are rows among the others in the groups Planning, Work, and Notes and habits, with no separate workspace group, Habits appears in one row only, Calendar and Sharing are on, and Notes, Routines, Reviews, Focus, Time tracking, Locations and Habits are off

#### Scenario: Rows in order
- **WHEN** the user opens `/settings/features` in a workspace with every feature on
- **THEN** Planning lists Calendar, Routines, Reviews, Objectives, Goals and Time sectors, Work lists Focus, Time tracking, Energy levels, Billing (with Billing snippets under it while Billing is on), Locations and Sharing, and Notes and habits lists Notes, Habits, Unlinked mentions and Formatting button, in that order

#### Scenario: A feature row
- **WHEN** the user looks at the Focus row
- **THEN** it shows the Focus icon, the name Focus, its one line ending in "Learn more", and a switch named Focus

#### Scenario: A workspace feature from this page
- **WHEN** the owner of the workspace turns Routines on at Features while online
- **THEN** the workspace's `routines` switch becomes on for every member, as Settings → Workspaces → Features would do

#### Scenario: A member cannot change it
- **WHEN** a member who is not an owner or admin opens Features in a shared workspace
- **THEN** the workspace features' switches are disabled and each of those rows says "Set by the workspace owner", and the personal switches still work

#### Scenario: Habits switch on the Features page
- **WHEN** the owner of a new account turns Habits on at Features
- **THEN** the workspace's `habits` switch becomes on, the synced `habits` preference becomes `on`, and the Habits screen is offered as the habits capability specifies

#### Scenario: Habits turned off
- **WHEN** the user turns Habits off at Features
- **THEN** the synced `habits` preference becomes `off` and the workspace's switch stays as it was

#### Scenario: Objectives follows Reviews
- **WHEN** Reviews is off in the workspace
- **THEN** no Objectives row is shown

#### Scenario: Learn more
- **WHEN** the user activates Learn more on the Time sectors row
- **THEN** the Time sectors guide opens beside the page, and the page stays as it was

#### Scenario: In the section list
- **WHEN** a user opens Settings on a 1280 px wide screen
- **THEN** the pane and the Settings home's App card list Features right after General

#### Scenario: How you work after the move
- **WHEN** the user opens How you work in Account → Profile
- **THEN** the three method choices, the daily focus style, the bento order and the start guide are shown, no feature switch is shown, and one row links to Features

#### Scenario: Old anchor
- **WHEN** a user opens `/settings/account/profile#habits`
- **THEN** the Features section opens with the Habits row in view

#### Scenario: Offline switch
- **WHEN** the device is offline and the user turns Time sectors on at Features
- **THEN** the switch shows On at once, and the preference reaches the other devices on the next sync

#### Scenario: Offline workspace switch
- **WHEN** the device is offline
- **THEN** the workspace features' switches are disabled under one line saying turning them on needs a connection

#### Scenario: The owner turns Desk on
- **WHEN** the server owner turns Desk on at Features while online
- **THEN** `desks.enabled` becomes on, the switch stays on, and the owner and admins of a shared project can turn desk mode on in its "Desk…"

#### Scenario: Desk only for the owner
- **WHEN** a user who is not the server owner opens `/settings/features/all`
- **THEN** no Desk row is shown

#### Scenario: Desk offline
- **WHEN** the server owner opens Features while the device is offline
- **THEN** the Desk switch is disabled
