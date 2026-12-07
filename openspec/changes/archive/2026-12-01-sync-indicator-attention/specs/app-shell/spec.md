## MODIFIED Requirements

### Requirement: Sync status is quiet
The sidebar SHALL show the sync status only while it needs attention. While sync is healthy (synced, syncing, re-syncing after a restore, or uploading changes while online, however long they wait) nothing SHALL be shown for it; Settings → Data SHALL keep the state, the pending count, the last sync and whether live updates are connected, and the command palette's "Sync now" SHALL sync on demand. A state that needs attention SHALL take the brand line's place at the sidebar's end, in the same one-line slot, so nothing else in the sidebar moves when it appears or leaves. It SHALL be a warning while it recovers on its own (offline, a stale sync, or a demo's write budget used up, which the demo banner explains), shown with the hourglass icon in the warning tone, and an error while it needs the person (signed out, locked by encryption, two-factor set-up required, a server's limit, or a sync error such as a change the server refused), shown with the alert icon in the danger tone. Colour SHALL never be the only signal: in the expanded sidebar the words ("Offline · 2 pending", "Not synced since 14:05", "Signed out", "Locked", "Sync error") SHALL be visible beside the icon; on the icon rail the icon alone SHALL show, with the words in its tooltip; in the expanded sidebar the tooltip SHALL carry only a detail the words do not say, and none when there is no such detail; in both, the accessible name SHALL be the words followed by the detail (the server's sentence, what to do, or when it last synced). A click SHALL sync now; for a sync error it SHALL also show the sentence in full in a toast, and for two-factor set-up it SHALL open enrolment instead. The sync SHALL count as stale when it would otherwise be healthy (re-syncing after a restore included) but the last successful sync is more than 15 minutes old (or the page has been open for 15 minutes without one): it SHALL then read "Not synced since {time}" ("Not synced yet") as a warning, so changes that cannot sync for long are noticed online as well as offline. While a sync runs after a state that needs attention, the status SHALL keep that state's words, detail and severity, with the icon pulsing, until the sync settles, so retries do not switch between words and nothing.

#### Scenario: Synced
- **WHEN** the device is online, live and has no pending changes
- **THEN** no sync status is shown, the brand line is in its place, and Settings → Data reads "Up to date", the last sync time and "Live updates connected"

#### Scenario: An edit that uploads at once
- **WHEN** the device is online and the user renames a task, and the change reaches the server within a second
- **THEN** nothing is shown for the sync throughout

#### Scenario: Changes that keep waiting
- **WHEN** the device is online and a change is still pending 30 seconds after it was made, while syncs keep succeeding
- **THEN** nothing is shown for the sync; Settings → Data counts the change as waiting, and only a sync that stays without success for 15 minutes shows "Not synced since"

#### Scenario: Pending offline
- **WHEN** the device is offline with two unsynced changes
- **THEN** the sidebar's end reads "Offline · 2 pending" beside the hourglass in the warning tone at once, and its accessible name adds when it last synced

#### Scenario: Data stopped arriving
- **WHEN** the device is online and its last successful sync was an hour ago without an error
- **THEN** the sidebar's end reads "Not synced since" with that time as a warning, never nothing

#### Scenario: Needs the person
- **WHEN** the session ends, or an encrypted account's device is locked
- **THEN** the sidebar's end reads "Signed out" or "Locked" beside the alert icon in the danger tone, and its accessible name says what to do

#### Scenario: Icon rail
- **WHEN** the device goes offline while the sidebar is the icon rail
- **THEN** the hourglass alone takes the brand mark's place, and its tooltip and accessible name read "Offline" and when it last synced

#### Scenario: Nothing moves
- **WHEN** the status appears or leaves
- **THEN** the footer row's controls, the account name and the sidebar's scroller keep their size and place

#### Scenario: A failed sync retries
- **WHEN** the sidebar reads "Sync error" and the sync is tried again and fails again
- **THEN** "Sync error" and its detail stay throughout, the icon pulses while the retry runs, and the failure is announced once

#### Scenario: A retry that succeeds
- **WHEN** the sidebar reads "Offline · 2 pending" and the next sync uploads both changes
- **THEN** the words stay until the sync lands, and then the brand line returns

### Requirement: Sidebar structure
The sidebar SHALL show, top to bottom: the workspace control (the current workspace's picture and name, opening the workspace switcher, see "Workspace picture") with a search button beside it (search and commands), pinned at the top; then, in one scroller, the primary destinations Inbox, Today, Upcoming, Calendar (Day or Week, as last used), then a "More" group collapsed by default (Anytime, Someday, Assigned to me, Completed, Updates, Locations, Trash, New view, Ask when available), the Favourites group when the user has pinned anything in the current workspace, then Projects, Labels and Views, each collapsible with its state remembered on the device and its item count on the header while collapsed; then one pinned footer row holding the account (avatar and name, opening the account menu), the assistant launcher when the assistant is available, notifications; then, under it, the brand line (see "Brand line in the sidebar footer"), whose place the sync status takes while it needs attention (see "Sync status is quiet"). Every group, row and count SHALL be those of the current workspace. On a device that has not stored a state for a group, Projects SHALL start open and Labels and Views SHALL start closed. From 768 px with a fine pointer, More SHALL instead be a row after the primary destinations that opens a menu of those destinations, carrying the same marker on the row. Only the workspace control, and the footer with the day's schedule above it, SHALL be pinned, so promoted destinations never take the scroller's room; on a screen where everything fits, nothing scrolls. The Views group SHALL be shown only once the user has a saved view in the current workspace and the Labels group only once the user has a label there; an empty group shows nothing, not a placeholder sentence.

Outside Open Loops first, the primary destinations SHALL be listed in the user's destination order (`appearance-preferences` "Primary destination order"); the table below gives the default order.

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

The primary destinations and the More group SHALL depend on the user's "How you work" preference:

| Preference | Primary destinations | More group |
| --- | --- | --- |
| `lists` and `companion` | Inbox, Today, Upcoming, Calendar (Day or Week, as last used) | Loop home, Next, Waiting, Anytime, Someday, Assigned to me, Completed, Updates, Locations, Trash, New view, Review, Statistics, Ask when available |
| `first` | Loop home, Inbox, Today, Next, Waiting, Review | Upcoming, Calendar, Anytime, Someday, Assigned to me, Completed, Updates, Locations, Trash, New view, Statistics, Ask when available |

In `first` mode the primary destinations SHALL never exceed six and SHALL keep the order above. Promoted destinations SHALL be listed in the More group, and the stored promotion list and destination order SHALL be kept unchanged. The workspace control is not a destination and SHALL not count against the six.

#### Scenario: Default sidebar
- **WHEN** a user with projects, labels, saved views and no favourites opens the app on a 1280×800 screen on a device that never stored a group state
- **THEN** the workspace control, five primary destinations and the More group are visible above Projects (open), Labels (closed, "Labels 3") and Views (closed, "Views 2"), no Favourites group is shown, the footer is one row that is visible without scrolling, and only the part between the workspace control and the footer scrolls when the project tree is long

#### Scenario: One workspace
- **WHEN** an account that never created a workspace opens the app
- **THEN** the control shows the picture "P" and "Personal" on one line and opens the switcher with the one workspace, "New workspace" and "Manage workspaces"

#### Scenario: Groups follow the workspace
- **WHEN** the user switches from "Personal" (4 projects, 2 labels, 1 filter) to "Work" (6 projects, no labels, no filters)
- **THEN** the Projects group lists Work's six projects, no Labels or Views group is shown, the Favourites group shows Work's pinned items or nothing, and Inbox and Today show Work's counts

#### Scenario: Only two numbers at rest
- **WHEN** the same user has 8 Inbox tasks, 10 due today, projects with open tasks, labels in use and saved views with matches, and nothing is hovered or focused
- **THEN** the only visible counts in the sidebar are "8" on Inbox and "10" on Today (plus the item counts on the closed Labels and Views headers), and the Upcoming row shows no number

#### Scenario: Labels are reachable
- **WHEN** the user has forty projects and three labels
- **THEN** scrolling the middle part of the sidebar reaches the Labels group, and nothing inside it scrolls separately

#### Scenario: Promote a destination
- **WHEN** the user turns on "Show in sidebar" for Someday in Settings → Appearance
- **THEN** Someday appears among the primary destinations on every device of that user after sync, and leaves the More group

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
- **THEN** a menu lists the More destinations below the row, the projects keep their place in the scroller, choosing Someday opens it and closes the menu, and the More row is marked current while Someday is open

#### Scenario: No empty groups
- **WHEN** a new account with no saved view and no label opens the app
- **THEN** the sidebar shows no Views or Labels group and no placeholder sentence, and saving a first view brings the Views group back, closed, with its All action and "Views 1" on its header

#### Scenario: Favourites first
- **WHEN** the user has pinned a project, a label and a saved view
- **THEN** the Favourites group is the first group of the scroller, above Projects, the pinned project's count appears on hover and the pinned label and view show no count, and the Labels and Views groups are collapsed on a device that never stored a group state

#### Scenario: Open Loops first sidebar
- **WHEN** a user picks Open Loops first and opens the app on a 1280×800 screen
- **THEN** the primary destinations are Loop home, Inbox, Today, Next, Waiting and Review in that order, Upcoming and Calendar are in the More group, the workspace control sits above them without counting as a seventh, and the Review entry carries its rhythm marker as a dot

#### Scenario: Promotions kept across modes
- **WHEN** a user who promoted Someday switches to Open Loops first and later back to Companion
- **THEN** Someday is in the More group while in Open Loops first, and is a primary destination again after switching back, on every device after sync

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
- **WHEN** a Companion user who promoted Someday moved Today above Inbox and Someday above Upcoming in Settings → Appearance
- **THEN** the primary destinations read Today, Inbox, Someday, Upcoming, Calendar on every device after sync, and in Open Loops first they read Loop home, Inbox, Today, Next, Waiting, Review

#### Scenario: Many destinations on a short screen
- **WHEN** a user who promoted every destination, pinned favourites and has fourteen projects, labels and saved views opens the app on a 1024×600 screen with a mouse, or opens the drawer on a 390×640 phone
- **THEN** scrolling the sidebar moves the destinations up with the groups and reaches the last favourite and the last project, each can be clicked, the workspace control and the footer stay on screen, and the page itself does not scroll

### Requirement: Compact sidebar on a desktop
From 768 px the sidebar footer SHALL be one row: the account control (the person's avatar and name, truncated when the row is narrow) that opens the account menu, then, as icon buttons each with its name as tooltip and accessible name, the assistant launcher when the assistant is available, notifications and, while the sidebar is the collapsed rail, an Expand control (the page header's sidebar toggle collapses it). The account menu SHALL offer Settings, Help, Something isn't working, and Keyboard shortcuts, the first, second and fourth with their registered shortcuts shown, and after a separator Sign out, which opens the same confirmation as Settings → Account. Something isn't working SHALL have no shortcut. Below 768 px the footer SHALL be the same row with touch-height targets. With a fine pointer, sidebar rows SHALL be 32 px high and group headings tighter; with a coarse pointer rows keep their touch height. The sidebar's scroller SHALL have a thin scrollbar in the theme's border colour, stronger while the pointer or focus is inside it, and SHALL fade its top or bottom edge only while content is hidden past that edge, leaving the scrollbar itself unfaded.

#### Scenario: Short desktop window
- **WHEN** a user with twelve projects opens the app in a 1280×600 window with a mouse
- **THEN** at least eight projects are visible in the sidebar without scrolling, the footer takes one row, and the bottom edge of the scroller fades while projects are hidden below it

#### Scenario: Footer names
- **WHEN** a screen reader user moves through the footer row on a desktop
- **THEN** each control announces its name (the person's name as the account menu button, Notifications with its unread count), and the account menu's items announce Settings, Help, Something isn't working, Keyboard shortcuts and Sign out, with the shortcuts of Settings, Help, Keyboard shortcuts and Sign out as descriptions

#### Scenario: Help from the account menu
- **WHEN** the user opens the account menu and chooses Help, then later presses `g` then `?` from the Inbox
- **THEN** the Help page opens both times, the account control is marked current while Help, Settings or Import is open, and the page header's Help action and the command palette's "Open Help" still open it too

#### Scenario: Something isn't working from the account menu
- **WHEN** the user opens the account menu and chooses Something isn't working
- **THEN** the feedback dialog opens and the footer stays one row

#### Scenario: Sign out from the sidebar
- **WHEN** the user chooses Sign out in the account menu
- **THEN** the "Sign out of this device?" confirmation opens with focus on Cancel, Escape returns focus to the account control, and confirming proceeds exactly as from Settings → Account

#### Scenario: Narrow sidebar
- **WHEN** the sidebar is at its minimum width of 15 rem and the account name is "Alexandra Konstantinopoulou"
- **THEN** the name truncates with an ellipsis, every icon button of the row stays visible and at least 32 × 32 px, and nothing wraps to a second row

#### Scenario: Touch keeps its targets
- **WHEN** the sidebar is shown on a 768 px touch screen
- **THEN** More is the inline group, rows keep their touch height, project counts are visible without hovering, the footer is one row, and every control in the sidebar is at least 44 × 44 px

### Requirement: Quiet markers in the sidebar
State in the sidebar SHALL be marked with one language: a small dot in the accent colour, with the meaning in the element's tooltip and accessible name, never a filled or coloured badge with text. The rhythm marker on the Review entry SHALL be such a dot. The danger colour SHALL be reserved for errors. Markers are derived from local data, so they are correct offline and follow every sync; nothing is written for them.

#### Scenario: More on a desktop
- **WHEN** a user with a mouse on a 1280 px screen has a weekly review nine days overdue in Companion mode
- **THEN** the More row shows "MORE" with a chevron and no dot, opening it lists the destinations with a dot on Review whose accessible description reads "Review due · last weekly review 9 days ago", and the Updates item carries its unread badge

#### Scenario: Count on hover
- **WHEN** the user moves the pointer over "Website launch" (5 open tasks) in the Projects group
- **THEN** "5" appears at the row's right edge without the row growing, it disappears when the pointer leaves, Tab onto the row shows it again, and a screen reader reads the row as "Website launch, 5 open tasks" whether or not it is hovered

#### Scenario: Error marks stay
- **WHEN** a saved filter's query no longer parses and sync fails
- **THEN** the filter row keeps its error mark with the message in its accessible name, and the sidebar's end shows the alert icon in the danger colour with "Sync error" beside it

### Requirement: Running entry pill in the footer
While the user has a running time entry on a screen 768 px or wider, the sidebar footer SHALL stay one row: a pill in the accent-soft tint SHALL take the place of the account name beside the avatar, holding a timer icon, the elapsed time in tabular figures (`h:mm` from one hour, ticking every minute), the task's title truncated, and a Stop control inside the pill. Activating the pill SHALL open the task, or, when the entry is the running work stretch of the user's Focus session, the Focus screen with that session; activating Stop SHALL end the entry without opening the task. The avatar SHALL stay and the account menu SHALL still open from it with the person's name as the menu's name. On the icon rail the pill SHALL show the elapsed time alone, with the title and Stop in its tooltip and menu, and the menu SHALL offer "Go to Focus" in place of "Open the tracked task" for a Focus session's entry. During a Focus break with no entry running, the pill SHALL show the break instead, as focus-mode's "Break in sight" says. When no entry runs and no break is shown, the account name SHALL be shown as before. The pill SHALL be announced once when tracking starts and once when it stops, never per tick. The elapsed time is computed from the local entry, so it is right offline and follows a stop made on another device after sync.

#### Scenario: Pill replaces the name
- **WHEN** an entry on "Write the report" has run for 1 hour and 5 minutes on a 1280 px screen
- **THEN** the footer is one row reading avatar, "1:05 · Write the report" in a pill with a Stop control, then the assistant and bell, and no second line exists above or below it

#### Scenario: Stop from the pill
- **WHEN** the user activates Stop inside the pill
- **THEN** the entry ends with the local time, the pill is replaced by the account name without the row moving, "Tracking stopped" is announced once, and the task panel does not open

#### Scenario: Pill of a Focus session
- **WHEN** a Focus session runs and the user, on Upcoming, activates the pill's time and title
- **THEN** the Focus screen opens with the running session, and the task panel does not open

#### Scenario: Account menu while tracking
- **WHEN** the user activates the avatar while the pill is shown
- **THEN** the account menu opens with the person's name as its name and Settings, Help, Something isn't working, Keyboard shortcuts and Sign out

#### Scenario: Stopped elsewhere
- **WHEN** the entry is stopped on another device and this device syncs
- **THEN** the pill disappears and the account name returns without a reload

### Requirement: Brand line in the sidebar footer
The sidebar SHALL end with one quiet line under the footer row: the instance's mark at 14 px and its name with the running version ("OpenTodo 0.22.0"), at the metadata size in the faint tone, turning muted on hover and focus. On a branded instance the line SHALL show the owner's logo and name, followed by the version. Activating the line SHALL open Settings › About, which holds What's new. While What's new has an entry the user has not read, the line SHALL carry the quiet accent dot, its meaning in its accessible name. On the icon rail the line SHALL show the mark alone. In the phone drawer it SHALL end the drawer. The line SHALL add no primary destination and no scroll region. It is rendered from local data, with the version the app last received. While sync needs attention, the sync status SHALL take the line's place, at the same height (see "Sync status is quiet"), and the line SHALL return once sync is healthy.

#### Scenario: Unbranded
- **WHEN** a user opens the app on a 1280 px screen of an unbranded server running 0.22.0
- **THEN** the sidebar ends with the mark and "OpenTodo 0.22.0" in the faint tone under the account row, and activating it opens Settings › About

#### Scenario: Branded
- **WHEN** the owner set the name "Acme Tasks" and a logo
- **THEN** the line shows the logo and "Acme Tasks 0.22.0", and the header shows the workspace's picture, not the logo

#### Scenario: Unread news
- **WHEN** a new What's new entry has arrived that the user has not opened
- **THEN** the line carries the accent dot and its accessible name says there is something new, and the dot goes once the user has opened What's new

#### Scenario: Sync needs attention
- **WHEN** the device goes offline and later comes back and syncs
- **THEN** "Offline" takes the line's place at the same height while offline, and the mark and "OpenTodo 0.22.0" return once the sync lands
