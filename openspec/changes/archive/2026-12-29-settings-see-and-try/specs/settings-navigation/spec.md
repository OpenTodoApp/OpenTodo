## ADDED Requirements

### Requirement: Today settings page
Settings SHALL have a Today page at `/settings/today`, in the Your day group before Tasks, with the `sun` icon, holding what decides how the app opens and how Today fills: the start view (this device), the briefing switch, Morning, afternoon, evening (group by day part), Today holds (the Today limit), the daily focus and Done today at the end. Each of these SHALL be the same preference as before, saved the same way; only its place changes. The page SHALL open offline.

#### Scenario: Where the day's settings live
- **WHEN** a user looks for the Today limit, the daily focus and the start view
- **THEN** all three are rows of Settings → Today, and none of them is on Tasks or Account → Profile any more

#### Scenario: Offline
- **WHEN** a user opens `/settings/today` without a network connection
- **THEN** the page opens and every row saves, the start view on this device and the others as synced preferences

### Requirement: Live preview beside the settings
The Appearance, Today and Reminders pages and the Maps part of Server SHALL show a preview of what their settings change, drawn from fixed sample data and never from the user's tasks: Appearance shows a short Today list in the chosen mode, theme, accent, density, task rows, priority circles, full titles and text size; Today shows the sample day with the briefing, day parts, the limit and its "+n waiting" line, the daily focus and Done today; Reminders shows the reminders a sample timed task and a sample task with no time would ring, on a lock screen; Maps shows a sample map and the result of a sample address search with the chosen providers. The preview SHALL be drawn with the app's own components (the task row for lists), SHALL change as soon as a control changes, before the save completes, and SHALL return to the saved value if the save fails. The Maps preview SHALL sit above the map choices, since the server's Defaults page holds other settings too, and SHALL show nothing where the browser cannot draw a map. On the other pages, when the page's column is at least 52 rem wide the preview SHALL sit beside the controls and stay in view while the page scrolls; narrower, it SHALL stay at the top of the page, cut to its first two rows, while the controls scroll under it. The preview is a picture of the controls' state: it SHALL be hidden from assistive technology, SHALL NOT take focus or hold controls, and SHALL NOT add a scroll region of its own.

#### Scenario: Seeing a choice
- **WHEN** a user on `/settings/appearance` at 1280 px chooses Detailed for Task rows
- **THEN** the preview's rows gain their second line at once, and the choice is saved for all the user's devices

#### Scenario: Reminder preview
- **WHEN** a user on Reminders chooses None for tasks with a time and 09:00 for tasks with no time
- **THEN** the preview shows one reminder at 09:00 for the sample task with no time and none for the timed task

#### Scenario: Failed save
- **WHEN** saving a Appearance choice is refused
- **THEN** the control and the preview both return to the saved value and the error is said next to the control

#### Scenario: Phone
- **WHEN** a user opens Appearance on a 390 px wide screen
- **THEN** the preview's first two rows stay at the top while the controls scroll under them, with no second scroll area

### Requirement: One line per setting row
A setting row SHALL show its name and its control, and SHALL NOT show a description line under the name. Words a choice needs SHALL be in the choice itself (the labels of a segmented control, the line of a choice card) or in the preview. Each page SHALL keep one Help link, in its header; rows SHALL NOT carry "Learn more" links, except the feature rows of Features, which keep theirs. A row whose meaning is not clear from its name and its control SHALL be renamed or turned into a choice, not given a description.

#### Scenario: Appearance page
- **WHEN** a user opens `/settings/appearance` at 1280 px
- **THEN** no row has a grey line under its name, and the page's only Learn more is the Help link in the header

#### Scenario: Features keep their lines
- **WHEN** a user opens `/settings/features/all`
- **THEN** each feature row still shows its one-line description and its Learn more link

### Requirement: Where a setting applies, said once
Each Settings page SHALL say once, in a chip beside its title, where its settings apply: "On all your devices", "Only on this device" or "Everyone on this server". A row that applies elsewhere than the page says SHALL carry a small tag with its own scope ("This device"); no row SHALL repeat the page's scope in words.

#### Scenario: Mixed page
- **WHEN** a user opens Appearance
- **THEN** the header chip reads "On all your devices", the Vibration and Background picture rows carry "This device", and no other row mentions devices

#### Scenario: Server page
- **WHEN** the owner opens Server
- **THEN** the chip reads "Everyone on this server"

### Requirement: Provider choices with Try it
Where a setting picks an outside service (the map style, address search, speech to text), Settings SHALL offer the known providers as choice cards, each with its name and one line ("Free, no key. Recommended."), and a last card for the owner's own address. Choosing a card SHALL save at once. The own-address card, and a provider that needs a key, SHALL show the address or key field and a Try it button; Try it SHALL save the field and then run one real request through the server's existing routes (a sample address search, a map style load, a short sample of speech), and SHALL say in one line whether it worked ("Map loaded in 140 ms", or what failed). When it failed, the line SHALL offer to put back the provider that last worked. Saving SHALL follow "Settings save behaviour" for one control; no provider choice SHALL need a separate Save button. These choices are server settings: offline they are disabled with the panel's offline note.

#### Scenario: Default map
- **WHEN** the owner opens the Maps part of Server
- **THEN** OpenFreeMap and Photon are the chosen cards, no address field is shown, and there is no Save button

#### Scenario: Own map style
- **WHEN** the owner chooses Your own map style, types an address and activates Try it
- **THEN** the address is saved, the map in the preview loads from it, and the line says it worked

#### Scenario: Failed try
- **WHEN** Try it cannot load the map style
- **THEN** the line says the style could not be loaded and offers to put back OpenFreeMap, and the address stays in the field

### Requirement: Try something new on the Settings home
The Settings home SHALL show a "Try something new" strip after "Needs attention": one card for each feature that is off, from the same list as the sidebar's features button, at most three: first a feature a release added that the account has not been offered yet, then, for the workspace's owner and admins while online, the workspace features that are off in the setup's discovery order, then the person's own off-by-default switches that are off. Each card SHALL have the feature's icon, name, one line and a Turn on button, then a link that names how many more are off (or "All features") and opens the Features page. Turn on SHALL write the same switch as the feature's row on the Features page, with the same rules (Habits also turns on the user's own switch), and the card SHALL then show On until the page is left. Showing a new feature SHALL record it as offered, as opening the sidebar's sheet does. Below 1024 px the strip SHALL follow the section list, one card per row. The strip SHALL NOT be shown on the demo, and SHALL be hidden when no feature is off.

#### Scenario: New account
- **WHEN** a new account opens `/settings` at 1280 px
- **THEN** the strip shows People (new, and now recorded as offered), Notes and Habits, each with its line and Turn on, and a link to the other features that are off

#### Scenario: Turning one on
- **WHEN** the user activates Turn on on the Notes card
- **THEN** Notes is on, as on the Features page, the card reads On, and Notes is in the sidebar

#### Scenario: A member
- **WHEN** a member who cannot change the workspace's switches opens the Settings home
- **THEN** the strip shows only their own switches that are off, such as People and Goals

#### Scenario: Everything on
- **WHEN** every feature the user may turn on is on
- **THEN** no strip is shown

## MODIFIED Requirements

### Requirement: Settings groups
The section list SHALL show sections, called pages, in this order and in these groups (settings-see-and-try). You: Account, Appearance. Your day: Today, Tasks (route id `general`), Reminders (route id `notifications`), Capture. Extras: Features. Together and connected: Workspaces, Apps and calendars (route id `integrations`), AI, Data. This server: People, Server, after the others. About SHALL NOT be listed among the sections: the phone list's footer line and, from 1024 px, a quiet "About and support" row at the end of the navigation pane SHALL open it, and `/settings/about` SHALL keep opening it. Groups SHALL be labelled headings, a group with no visible section SHALL be omitted, and each group's list SHALL be exposed to assistive technology under its heading.

#### Scenario: Group headings for screen readers
- **WHEN** a screen reader user moves through the list
- **THEN** each group is announced by its heading before its section links, and the This server group is absent for a member

#### Scenario: Owner order
- **WHEN** the owner opens the list
- **THEN** the thirteen pages appear in the five groups in the stated order, and About and support follows them

#### Scenario: About from the list
- **WHEN** a member opens `/settings` on a 390 px wide screen and activates About and support in the footer line
- **THEN** the About page opens at `/settings/about`

### Requirement: Settings sub-pages
A page SHALL hold its settings in titled groups on one page, and SHALL NOT be an overview of sub-pages. A record list or a set-up flow that does not fit a row (webhooks, API tokens, app passwords, calendar apps, issue sources, backups, the audit log, users, single sign-on, outgoing email, the sidebar destinations, the task fields, your themes) SHALL be one row on its page, with its name, its state in a word or a number ("2", "Off", "None", "Two-factor off") and a chevron, that opens a detail view at `/settings/<page>/<detail>` with a back action to its page. Detail views SHALL NOT be listed in the navigation. A state shown in the warning or danger tone in a detail view SHALL be shown in the same tone on its row. States SHALL load together when the page opens and SHALL be left out offline or when the server refuses them. An unknown or hidden detail id SHALL open the page and replace the address. Pages and detail views are client screens and open offline.

#### Scenario: Integrations overview
- **WHEN** the owner with two webhooks and calendar feeds off opens `/settings/integrations`
- **THEN** Apps and calendars shows its groups on one page, the Webhooks row reads "2" and the Calendar feeds row reads "Off", and no overview of sub-pages is shown

#### Scenario: Opening a sub-page
- **WHEN** the user activates the Webhooks row
- **THEN** the address becomes `/settings/integrations/webhooks`, the detail view shows the webhooks with "Webhooks" as its title, and Back returns to Apps and calendars with focus on the Webhooks row

#### Scenario: Overview offline
- **WHEN** a user opens `/settings/integrations` without a network connection
- **THEN** every row is listed and opens its detail view, and no row shows a state

#### Scenario: Admin's People
- **WHEN** an admin opens `/settings/people`
- **THEN** the users and members are shown on the People page itself, and `/settings/people/access-policies` opens the same page scrolled to Access policies

#### Scenario: Unknown sub-page
- **WHEN** a user opens `/settings/integrations/nonsense`
- **THEN** Apps and calendars is shown and the address becomes `/settings/integrations`

#### Scenario: Appearance pages
- **WHEN** a user opens `/settings/appearance`
- **THEN** Appearance shows Colours, Lists and Feel on one page with the preview, and its Sidebar and Task details rows open the Layout detail view

#### Scenario: Warning on the overview
- **WHEN** the owner of a server where no backup has run and outgoing email is not configured opens `/settings/server`
- **THEN** the Backups and Outgoing email rows show their state with a warning dot, and the other rows keep the neutral style

#### Scenario: General overview lists Features
- **WHEN** a user opens `/settings/general`
- **THEN** Tasks shows priorities, completing tasks, how tasks open, the task fields row and the keyboard row on one page, and the Focus timer, Notes and Maps rows are on Features

### Requirement: Sub-page navigation
From 1024 px the navigation pane SHALL list one row per page, mark the open page as the current page, and SHALL NOT list detail views; a detail view's header SHALL read as a breadcrumb "Settings › <page> › <detail>", where the page links back to its page. Below 1024 px each level SHALL be its own screen: the page list, the page with a back action to the list, and the detail view with a back action to its page. Going back from a detail view to its page SHALL put focus on that detail's row; opening a page or a detail view SHALL put focus on its heading. A page's Help link SHALL open its guide.

#### Scenario: Breadcrumb on a wide screen
- **WHEN** a user opens `/settings/integrations/webhooks` on a 1280 px wide screen
- **THEN** the header reads "Settings › Apps and calendars › Webhooks", "Apps and calendars" opens `/settings/integrations`, the pane marks Apps and calendars as the current page and lists no Webhooks row, and Help opens the webhooks guide section

#### Scenario: Between two sub-pages
- **WHEN** a user on `/settings/integrations/webhooks` at 1280 px wide activates Reminders in the pane
- **THEN** the address becomes `/settings/notifications`, the Reminders page is shown, and focus is on its heading

#### Scenario: Back on a phone
- **WHEN** a user on a 390 px wide screen opens Apps and calendars, then API tokens, then Back
- **THEN** Apps and calendars is shown with focus on its API tokens row, and Back again shows the page list

### Requirement: Settings sections and routes
Settings SHALL be split into pages at `/settings/<id>`: `account`, `appearance`, `today`, `general` (Tasks), `notifications` (Reminders), `capture`, `features`, `workspaces`, `integrations` (Apps and calendars), `ai`, `data`, `people`, `server` and `about`, and a page's detail views SHALL be at `/settings/<page>/<detail>` (see "Settings sub-pages"). From 1024 px wide `/settings` SHALL open the Settings home (see "Settings overview") and below it SHALL show the page list; `/settings/import` SHALL keep the import screen. An unknown page SHALL open the first visible page. Pages are client screens and open offline; rows that need the server show their offline state inside the page.

#### Scenario: Deep link
- **WHEN** a signed-in user opens `/settings/integrations` directly or reloads it
- **THEN** Apps and calendars is shown with its calendar apps, calendar feeds, issues, webhooks, your apps, links to other apps and API tokens rows

#### Scenario: Back and forward
- **WHEN** a user opens Tasks, then Apps and calendars, then presses the browser's back button
- **THEN** Tasks is shown again, and forward returns to Apps and calendars

#### Scenario: Unknown section
- **WHEN** a user opens `/settings/nonsense`
- **THEN** the Account page is shown and the address becomes `/settings/account`

#### Scenario: Back from linking a provider
- **WHEN** a user finishes linking a single sign-on identity from Linked accounts
- **THEN** the browser returns to `/settings/account` scrolled to Security, and the Linked accounts row confirms the link

#### Scenario: Import keeps its address
- **WHEN** a user opens `/settings/import`
- **THEN** the import screen opens as before, and its back link leads to the Data page

#### Scenario: Offline section
- **WHEN** a user opens `/settings/account` without a network connection
- **THEN** the page opens, and each row that needs the server shows that it needs a connection instead of stale or empty data

### Requirement: Settings overview
There SHALL be no separate overview page of sections. Below 1024 px wide the page list (profile card, search field, grouped pages with icon, name and the state word where the page has one, the "Try something new" cards, the free-software footer) SHALL be the whole screen, where each entry is a link at least 44 px tall that opens its page. From 1024 px wide the list SHALL be a navigation pane of 240 px beside the page, its controls starting at the page gutter (see app-shell "One page rhythm"), separated from it by a hairline: the search field showing its `/` key, the group labels, and one 30 px row per page with its icon and name, the current one on the selected surface; the pane SHALL NOT repeat the profile card, the descriptions or the footer, and SHALL NOT list detail views. From 1024 px wide, `/settings` SHALL open the Settings home: a "Needs attention" strip (see "Settings home needs attention"), the "Try something new" strip, and one card per group that lists that group's pages with the state word each page shows. A name that does not fit its row SHALL be truncated visually and the row's accessible name SHALL be the full name. The pane SHALL keep scrolling inside itself. Pressing `/` on a Settings page outside a text field SHALL focus the search field.

#### Scenario: Phone overview
- **WHEN** a member opens `/settings` on a 390 px wide screen
- **THEN** they see the profile card, the search field, the groups You, Your day, Extras and Together and connected with their pages as tappable rows, no This server group, the "Try something new" cards when a feature is off, and the footer line with About and support

#### Scenario: Opening a section
- **WHEN** the user activates the Capture entry
- **THEN** the address becomes `/settings/capture` and the Capture page is shown

#### Scenario: Desktop list
- **WHEN** the owner opens `/settings` on a 1280 px wide screen
- **THEN** the navigation pane is on the left, the Settings home is beside it with "Needs attention", "Try something new" and the group cards, no page is open, and the address is `/settings`

#### Scenario: Navigation pane
- **WHEN** a user opens `/settings/notifications` on a 1440 px wide screen
- **THEN** the pane beside the page is 240 px wide with a hairline on its right, shows the search field with a `/` key, the group labels and one row per page with icon and name, marks Reminders on the selected surface, lists nothing under it, and shows no profile card, descriptions or footer

#### Scenario: A section without sub-pages
- **WHEN** the owner opens `/settings/workspaces` on a 1280 px wide screen
- **THEN** the pane lists Workspaces as a single row with nothing nested under it

#### Scenario: One visible page
- **WHEN** an admin opens `/settings/people` on a 1280 px wide screen
- **THEN** the pane lists People as a single row with nothing nested under it, and the page is the users list itself

#### Scenario: Slash focuses search
- **WHEN** a keyboard user on `/settings/general` presses `/` while no text field has focus
- **THEN** focus moves to the settings search field and no character is typed

#### Scenario: No section name is cut in the pane
- **WHEN** Settings → Account is open on a 1280 px screen in English
- **THEN** every page name in the pane shows whole, and in German a name longer than its row is cut as before, with its full name as the row's accessible name

### Requirement: Account and General section contents
Account SHALL hold the profile and how you work, then Security (the session, password, two-factor, passkeys, linked accounts, encryption and recent activity, each a row or a detail view), Language and region (the language, date and time, and the calendar grid) and invitations, on one page. Today SHALL hold the start view, the briefing (one synced "Show the briefing" switch, the same preference as the day pages' Hide briefing, screen id `settings/briefing`), day parts, the Today limit, the daily focus and Done today. Tasks (route id `general`) SHALL hold priorities, completing tasks, how tasks open, the task fields and the keyboard. Features SHALL be the feature switches at `/settings/features/all` (see "Features page"), with one row each for the Focus timer (screen id `settings/focus`), Notes and Maps that opens its detail view at `/settings/features/focus`, `/settings/features/notes` and `/settings/features/maps`; `/settings/features` SHALL open `/settings/features/all`.

#### Scenario: Where a setting lives
- **WHEN** the user looks for passkeys, for the date and time format and for the Habits switch
- **THEN** passkeys are found in Account's Security group, date and time in Account's Language and region group, and the Habits switch on Features

#### Scenario: Focus settings
- **WHEN** the user looks for the Pomodoro work length or the break reminder
- **THEN** both are found in the Focus timer detail view, opened from its row on Features, and its Help link opens the focus guide

#### Scenario: Briefing switch
- **WHEN** the user searches settings for "briefing"
- **THEN** "Briefing under the title" is listed under Today, on a page whose chip says "On all your devices"

### Requirement: Legacy settings addresses
Addresses of earlier layouts SHALL open the page or detail view that now holds their content and replace the address without adding a history entry. The earlier ones keep their targets, rewritten to the page that now holds them: `security`, `encryption`, `activity`, `account/security`, `account/language`, `account/profile` and `account/invitations` → `account`, scrolled to that group; `preferences` → `general`; `projects` → `data`; `ai` → `ai`; `admin` and `access` → `people`; `backups` → `server/backups`; `general/features` → `features/all`; `general/focus`, `general/notes` and `general/maps` → `features/focus`, `features/notes` and `features/maps`; `language` → `account`, scrolled to Language and region. The sub-pages of the 2026-12-17 layout SHALL open their new place: `general/start` → `today`; `general/priorities`, `general/tasks` and `general/keyboard` → `general`, scrolled to that group; `appearance/theme` and `appearance/layout` → `appearance`; `notifications/<page>` → `notifications`, scrolled to that group; `capture/<page>` → `capture`, scrolled to that group; `integrations/calendars` → `integrations/caldav`; a sub-page that became a detail view keeps its address. An address with the anchor of an earlier page SHALL open the page that now holds the anchor, scrolled to it.

#### Scenario: Old General link
- **WHEN** a user opens a bookmark to `/settings/general`
- **THEN** the Tasks page is shown with priorities, completing tasks, how tasks open, task fields and keyboard, and the address stays `/settings/general`

#### Scenario: Old Account link
- **WHEN** a user opens `/settings/account`
- **THEN** the Account page is shown with the profile, Security, Language and region and invitations groups

#### Scenario: Old Security link
- **WHEN** a user opens a bookmark to `/settings/security`
- **THEN** Account is shown scrolled to Security, the address bar reads `/settings/account`, and pressing back leaves Settings

#### Scenario: Old Preferences link
- **WHEN** a user opens `/settings/preferences`
- **THEN** the Tasks page is shown and the address reads `/settings/general`

#### Scenario: Old anchor
- **WHEN** a user opens `/settings/general#date-time-heading`
- **THEN** Account is shown with the Date and time group focused, and the address reads `/settings/account`

#### Scenario: Old Features link
- **WHEN** a user opens a bookmark to `/settings/general/features`
- **THEN** the feature switches are shown, the address reads `/settings/features/all`, and pressing back leaves Settings

#### Scenario: Old Focus timer link
- **WHEN** a user opens a bookmark to `/settings/general/focus`
- **THEN** the Focus timer detail view is shown and the address reads `/settings/features/focus`

#### Scenario: Old start view link
- **WHEN** a user opens a bookmark to `/settings/general/start`
- **THEN** the Today page is shown and the address reads `/settings/today`
