## MODIFIED Requirements

### Requirement: Features page
Features SHALL be a section of its own at `/settings/features`, in the How you work group after Tasks, with the `sliders-horizontal` icon; its first page, All features at `/settings/features/all`, SHALL list every switchable feature once, as setting rows, in three groups: Planning (Calendar, Routines, Task templates, Reviews, Objectives while Reviews is on, Goals, Time sectors), Work (Focus, Time tracking, Energy levels, Billing, with Billing snippets under it while Billing is on, Locations) and Notes and habits (Notes, Habits, Unlinked mentions, Formatting button). Each feature row SHALL show the feature's icon, its name, its one-line description ending in a "Learn more" link, in the line's colour, that opens the feature's guide beside the page (screen id `features/<feature>`), and its switch. The rows of the workspace features (Notes, Calendar, Routines, Task templates, Reviews, Focus, Time tracking, Locations) SHALL show and write the current workspace's switch (the default workspace's in All workspaces), with the workspace rules: only the owner and admins change it, online and not on the demo; a row the user cannot change SHALL have its switch disabled and say "Set by the workspace owner", and while offline one line at the top SHALL say that turning those on needs a connection. While Task templates is off and the current workspace holds templates, its row SHALL also show their number ("3 templates") as a link to the Task templates page, where they can be stopped (`task-templates` "Templates while the feature is off"). The Habits row SHALL be on when the workspace allows Habits and the user's Habits preference is on; turning it on SHALL also turn the workspace's Habits switch on when it was off, for the owner and admins online, and turning it off SHALL change only the user's preference. The other switches SHALL save the user's synced preference at once, offline included, and keep its data. How you work in Account → Profile SHALL keep the method choices and the start guide, and SHALL link to this section with one row. The section SHALL open offline.

#### Scenario: Workspace switches first
- **WHEN** a new account opens `/settings/features`
- **THEN** the workspace switches are rows among the others in the groups Planning, Work, and Notes and habits, with no separate workspace group, Habits appears in one row only, Calendar is on, and Notes, Routines, Task templates, Reviews, Focus, Time tracking, Locations and Habits are off

#### Scenario: Rows in order
- **WHEN** the user opens `/settings/features` in a workspace with every feature on
- **THEN** Planning lists Calendar, Routines, Task templates, Reviews, Objectives, Goals and Time sectors, Work lists Focus, Time tracking, Energy levels, Billing (with Billing snippets under it while Billing is on) and Locations, and Notes and habits lists Notes, Habits, Unlinked mentions and Formatting button, in that order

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

#### Scenario: Templates while Task templates is off
- **WHEN** an editor opens Features in a workspace that has Task templates off and holds three templates
- **THEN** the Task templates row shows "3 templates" as a link, and the link opens the Task templates page with its line that the feature is off and the three templates
