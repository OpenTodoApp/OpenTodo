## MODIFIED Requirements

### Requirement: Sidebar structure
The sidebar SHALL show, top to bottom: the workspace control (the current workspace's picture and name, opening the workspace switcher, see "Workspace picture") with a search button beside it (search and commands), pinned at the top; from 768 px with a fine pointer the search button SHALL instead be a search field under the workspace control, as wide as the sidebar's rows, reading "Search" with the palette's shortcut (⌘K, Ctrl K elsewhere) at its end and opening the same palette, and a New task button SHALL take the search button's place beside the workspace control; then, in one scroller, the primary destinations Inbox, Today, Upcoming, Anytime, Calendar (Day, Week, Month, Quarter or Plan, as last used) and Views, then a "More" group collapsed by default (Completed, Review, Statistics, Focus, Habits while on, Updates when a project is shared, Locations, Routines, Trash, New view, Ask when available, then Add features while the current workspace has a feature off, opening Settings → Features), the Favourites group when the user has pinned anything in the current workspace, then Projects, Labels and Views, each collapsible with its state remembered on the device and its item count on the header while collapsed; then one pinned footer row holding the account (avatar and name, opening the account menu), the assistant launcher when the assistant is available, notifications, which ends the sidebar; the sync status SHALL be one line above that row while it needs attention (see "Sync status is quiet"). The sidebar SHALL NOT show the instance's name or the running version, which are in Settings → About. Every group, row and count SHALL be those of the current workspace. On a device that has not stored a state for a group, Projects SHALL start open and Labels and Views SHALL start closed. From 768 px with a fine pointer, More SHALL instead be a row after the primary destinations that opens a menu of those destinations, carrying the same marker on the row. Only the workspace control, and the footer with the day's schedule above it, SHALL be pinned, so promoted destinations never take the scroller's room; on a screen where everything fits, nothing scrolls. The Views group SHALL be shown only once the user has a saved view in the current workspace and the Labels group only once the user has a label there; an empty group shows nothing, not a placeholder sentence.

The primary destinations SHALL be the same six in every "How you work" mode, within the interface budget of six (`web/src/app/budget.json`), and SHALL be listed in the user's destination order (`appearance-preferences` "Primary destination order"); the list above gives the default order. All projects is opened from the Projects group's "All" action and `g Shift+P`, not from a seventh destination. Waiting, Someday and Assigned to me are built-in views on the Views page (`custom-views` "Built-in views"), pinned to Favourites like any view; the Loop home, Next, the Daily check and the Calendar's Year are not destinations (their addresses open Today, Anytime, Today and Month).

Counts SHALL follow the user's sidebar counts preference (`appearance-preferences` "Sidebar counts preference").

With the default (Inbox and Today):
- counts SHALL be visible at all times on Inbox, Today and collapsed group headers only;
- a project's count SHALL be visible while its row is hovered or focused, and at all times on a coarse pointer;
- favourites follow the rule of their own kind;
- view rows and label rows SHALL show no count.

With every count on:
- project, label and saved-view rows and their favourites SHALL show their open-task count at all times, and no number while the count is zero; dashboards show none;
- on a fine pointer, while such a row is hovered or focused, its menu button SHALL take the count's place without the row growing.

Every row that has a count SHALL carry it in its accessible name. The unread badges of shared projects and of Updates are governed by `activity-feed` and are unchanged. The workspace control SHALL carry one accent dot while another workspace has unread updates, with the workspace names in its tooltip and accessible name.

Promoted destinations (`appearance-preferences` "Sidebar destinations preference") SHALL follow the six and leave the More group. The workspace control is not a destination and SHALL not count against the six. A stored promotion or order entry naming a destination that no longer exists SHALL be ignored and kept in the row unchanged.

#### Scenario: Default sidebar
- **WHEN** a user with projects, labels, saved views and no favourites opens the app on a 1280×800 screen on a device that never stored a group state
- **THEN** the workspace control with New task beside it, the search field with its shortcut, six primary destinations and the More group are visible above Projects (open), Labels (closed, "Labels 3") and Views (closed, "Views 2"), no Favourites group is shown, the footer is one row that is visible without scrolling, and only the part between the workspace control and the footer scrolls when the project tree is long

#### Scenario: One workspace
- **WHEN** an account that never created a workspace opens the app
- **THEN** the control shows the picture "P" and "Personal" on one line and opens the switcher with the one workspace, "New workspace" and "Manage workspaces"

#### Scenario: Groups follow the workspace
- **WHEN** the user switches from "Personal" (4 projects, 2 labels, 1 filter) to "Work" (6 projects, no labels, no filters)
- **THEN** the Projects group lists Work's six projects, no Labels or Views group is shown, the Favourites group shows Work's pinned items or nothing, and Inbox and Today show Work's counts

#### Scenario: Only two numbers at rest
- **WHEN** the same user has 8 Inbox tasks, 10 due today, projects with open tasks, labels in use and saved views with matches, and nothing is hovered or focused
- **THEN** the only visible counts in the sidebar are "8" on Inbox and "10" on Today (plus the item counts on the closed Labels and Views headers), and the Upcoming and Anytime rows show no number

#### Scenario: Labels are reachable
- **WHEN** the user has forty projects and three labels
- **THEN** scrolling the middle part of the sidebar reaches the Labels group, and nothing inside it scrolls separately

#### Scenario: Promote a destination
- **WHEN** the user turns on "Show in sidebar" for Completed in Settings → Appearance
- **THEN** Completed appears after the six primary destinations on every device of that user after sync, and leaves the More group

#### Scenario: Collapse a group
- **WHEN** the user has six saved views and collapses the Views group, then reloads the app on the same device
- **THEN** the Views header reads "Views 6" with no rows under it, and on the user's other devices the Views group keeps its own state

#### Scenario: Stored state wins over the default
- **WHEN** the user opened the Labels group on this device before this version, so the device stores it as open, and the app is updated
- **THEN** the Labels group is still open on this device, and a device that never stored a state shows it closed

#### Scenario: Two groups closed
- **WHEN** the user collapses Views and Labels
- **THEN** the Projects group has the whole height of the scroller, and its "All" and add actions still work on the collapsed groups' headers

#### Scenario: More open on a phone
- **WHEN** a user with 25 projects opens the drawer on a 390×640 phone, opens More and swipes up on the drawer
- **THEN** the drawer's scroller, which holds the primary destinations, More and the groups below it, scrolls and reaches the last project, the workspace control and the footer stay in place, and the page behind the drawer does not move

#### Scenario: More on a desktop
- **WHEN** a user on a 1280×600 screen with a mouse selects More
- **THEN** a menu lists the More destinations below the row, the projects keep their place in the scroller, choosing Completed opens it and closes the menu, and the More row is marked current while Completed is open

#### Scenario: No empty groups
- **WHEN** a new account with no saved view and no label opens the app
- **THEN** the sidebar shows no Views or Labels group and no placeholder sentence, and saving a first view brings the Views group back, closed, with its All action and "Views 1" on its header

#### Scenario: Favourites first
- **WHEN** the user has pinned a project, a label and a saved view
- **THEN** the Favourites group is the first group of the scroller, above Projects, the pinned project's count appears on hover and the pinned label and view show no count, and the Labels and Views groups are collapsed on a device that never stored a group state

#### Scenario: Open Loops first sidebar
- **WHEN** a user picks Open Loops first and opens the app on a 1280×800 screen
- **THEN** the primary destinations are Inbox, Today, Upcoming, Anytime, Calendar and Views, as in every mode, and the Review entry is in the More group with its rhythm marker as a dot

#### Scenario: Promotions kept across modes
- **WHEN** a user who promoted Completed switches to Open Loops first and later back to Companion
- **THEN** Completed follows the six primary destinations in both modes, on every device after sync, and the stored promotion list is unchanged

#### Scenario: A removed destination was promoted
- **WHEN** a user had promoted Loop home, Next and Someday before this version and opens the app
- **THEN** the primary destinations are the six, Someday is listed in the Favourites group as a pinned built-in view, nothing names the Loop home or Next, and the stored promotion list is unchanged

#### Scenario: Unread in another workspace
- **WHEN** the user is in "Personal" and a shared project in "Work" receives activity the user has not seen
- **THEN** the workspace control shows one accent dot, its tooltip reads "Updates in Work", and the dot leaves once the user has seen the updates

#### Scenario: Locations in More
- **WHEN** the user opens the More group, in any "How you work" mode
- **THEN** Locations is listed after Updates and before Trash, and it is never a primary destination

#### Scenario: Rules in More
- **WHEN** the user opens the More group, in any "How you work" mode
- **THEN** Rules (OpenSpec `automation-rules`) is listed after Locations and before Trash, and it is never a primary destination

#### Scenario: Every count on
- **WHEN** the user chose "Every list" for sidebar counts and has "Website launch" (5 open tasks), the label "errand" (3), the view "Waiting" (2), a project with nothing open, and nothing hovered
- **THEN** the rows read "Website launch 5", "errand 3" and "Waiting 2", the empty project shows no number, and each accessible name still states its count

#### Scenario: Menu in the count's place
- **WHEN** every count is on and the user points at "Website launch" with a mouse
- **THEN** the "5" is replaced in the same place by the row's ⋯ button, the row does not grow, and the number comes back when the pointer leaves

#### Scenario: Collapsed parent totals
- **WHEN** every count is on and the user collapses "Home" (2 open tasks) whose sub-projects hold 3 and 4
- **THEN** the "Home" row reads 9, and expanding it shows 2 on "Home" and 3 and 4 on its sub-projects

#### Scenario: Reordered destinations
- **WHEN** a user moved Today above Inbox and Views above Upcoming in Settings → Appearance
- **THEN** the primary destinations read Today, Inbox, Views, Upcoming, Anytime, Calendar on every device after sync, in every "How you work" mode

#### Scenario: Many destinations on a short screen
- **WHEN** a user who promoted every destination, pinned favourites and has fourteen projects, labels and saved views opens the app on a 1024×600 screen with a mouse, or opens the drawer on a 390×640 phone
- **THEN** scrolling the sidebar moves the destinations up with the groups and reaches the last favourite and the last project, each can be clicked, the workspace control and the footer stay on screen, and the page itself does not scroll

### Requirement: Sync status is quiet
The sidebar SHALL show the sync status only while it needs attention. While sync is healthy (synced, syncing, re-syncing after a restore, or uploading changes while online, however long they wait) nothing SHALL be shown for it; Settings → Data SHALL keep the state, the pending count, the last sync and whether live updates are connected, and the command palette's "Sync now" SHALL sync on demand. A state that needs attention SHALL be one line at the foot of the sidebar, above the footer row, so that row does not move when it appears or leaves. It SHALL be a warning while it recovers on its own (offline, a stale sync, or a demo's write budget used up, which the demo banner explains), shown with the hourglass icon in the warning tone, and an error while it needs the person (signed out, locked by encryption, two-factor set-up required, a server's limit, or a sync error such as a change the server refused), shown with the alert icon in the danger tone. Colour SHALL never be the only signal: in the expanded sidebar the words ("Offline · 2 pending", "Not synced since 14:05", "Signed out", "Locked", "Sync error") SHALL be visible beside the icon; on the icon rail the icon alone SHALL show, with the words in its tooltip; in the expanded sidebar the tooltip SHALL carry only a detail the words do not say, and none when there is no such detail; in both, the accessible name SHALL be the words followed by the detail (the server's sentence, what to do, or when it last synced). Activating the status SHALL open a popover with the full detail, Copy and Retry. The popover SHALL close when sync recovers. The two-factor set-up control SHALL open enrolment directly. The sync SHALL count as stale when it would otherwise be healthy (re-syncing after a restore included) but the last successful sync is more than 15 minutes old (or the page has been open for 15 minutes without one): it SHALL then read "Not synced since {time}" ("Not synced yet") as a warning, so changes that cannot sync for long are noticed online as well as offline. While a sync runs after a state that needs attention, the status SHALL keep that state's words, detail and severity, with the icon pulsing, until the sync settles, so retries do not switch between words and nothing.

#### Scenario: Synced
- **WHEN** the device is online, live and has no pending changes
- **THEN** no sync status is shown, and Settings → Data reads "Up to date", the last sync time and "Live updates connected"

#### Scenario: An edit that uploads at once
- **WHEN** the device is online and the user renames a task, and the change reaches the server within a second
- **THEN** nothing is shown for the sync throughout

#### Scenario: Changes that keep waiting
- **WHEN** the device is online and a change is still pending 30 seconds after it was made, while syncs keep succeeding
- **THEN** nothing is shown for the sync; Settings → Data counts the change as waiting, and only a sync that stays without success for 15 minutes shows "Not synced since"

#### Scenario: Pending offline
- **WHEN** the device is offline with two unsynced changes
- **THEN** the line reads "Offline · 2 pending" beside the hourglass in the warning tone at once, and its accessible name adds when it last synced

#### Scenario: Data stopped arriving
- **WHEN** the device is online and its last successful sync was an hour ago without an error
- **THEN** the line reads "Not synced since" with that time as a warning, never nothing

#### Scenario: Needs the person
- **WHEN** the session ends, or an encrypted account's device is locked
- **THEN** the line reads "Signed out" or "Locked" beside the alert icon in the danger tone, and its accessible name says what to do

#### Scenario: Icon rail
- **WHEN** the device goes offline while the sidebar is the icon rail
- **THEN** the hourglass alone shows above the footer's icons, and its tooltip and accessible name read "Offline" and when it last synced

#### Scenario: Nothing moves
- **WHEN** the status appears or leaves
- **THEN** the footer row's controls and the account name keep their size and place, and only the sidebar's scroller gives up one line

#### Scenario: A failed sync retries
- **WHEN** the sidebar reads "Sync error" and the sync is tried again and fails again
- **THEN** "Sync error" and its detail stay throughout, the icon pulses while the retry runs, and the failure is announced once

#### Scenario: A retry that succeeds
- **WHEN** the sidebar reads "Offline · 2 pending" and the next sync uploads both changes
- **THEN** the words stay until the sync lands, and then the line leaves

### Requirement: Sidebar header row
The top of the sidebar SHALL be one header row holding the workspace control on the left (the current workspace's picture and name, see "Workspace picture"), then the search and commands button, then, in the Tasks space, the Add task button at the row's end (see "Add task in the sidebar"). The instance's mark and name SHALL NOT be in the header. The header row SHALL keep its left part a slot holding the workspace control, while its buttons and everything below the row stay unchanged. On the icon rail the row SHALL show the workspace's picture alone, centred, with the workspace's name as its tooltip and accessible name, and SHALL be followed at the top of the rail by Search and Add task (in the Tasks space), in that order, each as its mark alone with its name in the tooltip. The workspace's name SHALL be set in the interface typeface at the body size with the strong text tone. The header row SHALL be rendered from local data only and SHALL look the same offline.

#### Scenario: Header at rest
- **WHEN** a user opens the app on a 1280×800 screen in light and in dark
- **THEN** the sidebar starts with the workspace's 20 px picture, its name, the search button and the Add task button in one row of 40 px or less, and no tick-in-a-square image and no app mark is in the header

#### Scenario: Icon rail
- **WHEN** the user collapses the sidebar with `[`
- **THEN** the top of the rail shows the workspace's picture, then Search, then Add task; hovering or focusing the picture reads the workspace's name, and the footer holds no Search button

#### Scenario: Branded header
- **WHEN** the owner set a logo and the name "Acme Tasks"
- **THEN** the header row shows the workspace's picture and name, and neither the logo nor "Acme Tasks" is in the sidebar

#### Scenario: Replaceable left part
- **WHEN** the workspace control renders in the header's left part
- **THEN** the Add task and search buttons keep their place and shortcuts, the primary destinations start at the same vertical position, and the sidebar's tests for the destinations, groups and footer pass unchanged

#### Scenario: A long workspace name
- **WHEN** the workspace is named "Household and garden projects 2027" in the 256 px sidebar
- **THEN** the name ends with an ellipsis before the search button, the full name is the control's tooltip, and both buttons keep their size

#### Scenario: Notes space
- **WHEN** the Notes space is shown
- **THEN** the header row holds the workspace control and Search only, and Search stays where it is in the Tasks space

## REMOVED Requirements

### Requirement: Brand line in the sidebar footer
**Reason**: The line repeated the app's name and gave a version that matters only when something is wrong; the maintainer asked on 2026-12-27 to take it away in every app that has it.
**Migration**: The version, What's new and its dot are in Settings → About, which Settings lists as "About and support".
