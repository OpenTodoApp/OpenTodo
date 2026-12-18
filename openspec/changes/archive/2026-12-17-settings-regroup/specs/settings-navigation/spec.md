## MODIFIED Requirements

### Requirement: Settings overview
There SHALL be no separate overview page of sections. Below 1024 px wide the section list (profile card, search field, grouped sections with icon, name and one-line description, the free-software footer) SHALL be the whole screen, where each entry is a link at least 44 px tall that opens its section as a page, and that list SHALL NOT show a section's sub-pages. From 1024 px wide the list SHALL be a navigation pane of 240 px beside the page, its controls starting at the page gutter (see app-shell "One page rhythm"), separated from it by a hairline: the search field showing its `/` key, the group labels, and one 30 px row per section with its icon and name, the current one on the selected surface; the pane SHALL NOT repeat the profile card, the descriptions or the footer. From 1024 px wide, `/settings` SHALL open the Settings home: a "Needs attention" strip (see "Settings home needs attention") and one card per group (You, How you work, Together and connected, This server) that lists that group's sections with the state word each section shows. From 1024 px wide, when the open section has more than one sub-page this viewer may see, those sub-pages SHALL be listed directly under that section as further 30 px rows, indented, each with its icon and its name, linking to `/settings/<section>/<page>`. The section row SHALL still open the section's overview. A section with no sub-pages, and a section this viewer sees as a single page, SHALL list no rows under it. A name that does not fit its row SHALL be truncated visually and the row's accessible name SHALL be the full name. The pane SHALL keep scrolling inside itself. Pressing `/` on a Settings page outside a text field SHALL focus the search field.

#### Scenario: Phone overview
- **WHEN** a member opens `/settings` on a 390 px wide screen
- **THEN** they see the profile card, the search field, the groups You, How you work and Together and connected with their sections as tappable rows, no This server group, no sub-pages under any section, and the footer line with About and support

#### Scenario: Opening a section
- **WHEN** the user activates the Capture entry
- **THEN** the address becomes `/settings/capture` and the Capture section is shown

#### Scenario: Desktop list
- **WHEN** the owner opens `/settings` on a 1280 px wide screen
- **THEN** the navigation pane is on the left, the Settings home is beside it with the "Needs attention" strip and the four group cards, no section page is open, and the address is `/settings`

#### Scenario: Navigation pane
- **WHEN** a user opens `/settings/notifications` on a 1440 px wide screen
- **THEN** the pane beside the page is 240 px wide with a hairline on its right, shows the search field with a `/` key, the group labels and one row per section with icon and name, lists Reminders, Push notifications, Delivery channels and Weekly digest under Notifications, marks Notifications on the selected surface, and shows no profile card, section descriptions or footer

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
- **THEN** every section and sub-page name in the pane shows whole, "End-to-end encryption" included, and in German a name longer than its row ("Ende-zu-Ende-Verschlüsselung") is cut as before, with its full name as the row's accessible name

### Requirement: Settings groups
The section list SHALL show sections in this order and in these groups (settings-regroup). You: Account, Appearance. How you work: Tasks (route id `general`), Features, Notifications, Capture. Together and connected: Workspaces, AI, Integrations, Data. This server: People, Server, after the others. About SHALL NOT be listed among the sections: the phone list's footer line and, from 1024 px, a quiet "About and support" row at the end of the navigation pane SHALL open it, and `/settings/about` SHALL keep opening it. Groups SHALL be labelled headings, a group with no visible section SHALL be omitted, and each group's list SHALL be exposed to assistive technology under its heading.

#### Scenario: Group headings for screen readers
- **WHEN** a screen reader user moves through the list
- **THEN** each group is announced by its heading before its section links, and the This server group is absent for a member

#### Scenario: Owner order
- **WHEN** the owner opens the list
- **THEN** the twelve sections appear in the four groups in the stated order, and About and support follows them

#### Scenario: About from the list
- **WHEN** a member opens `/settings` on a 390 px wide screen and activates About and support in the footer line
- **THEN** the About page opens at `/settings/about`

### Requirement: Account and General section contents
Account SHALL hold profile and how you work (Profile), the session, password, two-factor, passkeys and linked accounts (Security), recent activity, and encryption, the language, date and time, and the calendar grid (Language and region), and invitations; Tasks (route id `general`) SHALL hold the start view and the briefing (one synced "Show the briefing" switch, the same preference as the day pages' Hide briefing, screen id `settings/briefing`), priorities, completing tasks and the keyboard; Features SHALL hold the feature switches (see "Features page") and the pages of the Focus timer (the timer mode and lengths, auto-start, the break reminder and the sound of OpenSpec change `focus-mode`, screen id `settings/focus`), Notes and Maps.

#### Scenario: Where a setting lives
- **WHEN** the user looks for passkeys, for the date and time format and for the Habits switch
- **THEN** passkeys are found on Account → Security, date and time on Account → Language and region, and the Habits switch on Features

#### Scenario: Focus settings
- **WHEN** the user looks for the Pomodoro work length or the break reminder
- **THEN** both are found in the Focus card of Features → Focus timer, and its Help link opens the focus guide

#### Scenario: Briefing switch
- **WHEN** the user searches settings for "briefing"
- **THEN** "Show the briefing" is listed under Tasks, and its card says the choice applies on all the user's devices

### Requirement: Legacy settings addresses
Addresses of earlier layouts SHALL open the section or sub-page that now holds their content and replace the address without adding a history entry: `security` → `account/security`; `encryption` → `account/encryption`; `activity` → `account/activity`; `preferences` → `general`; `projects` → `data`; `ai` → `integrations/assistant`; `admin` → `people`; `access` → `people/access-policies`; `backups` → `server/backups`; `general/features` → `features/all`; `language` and its pages → `account/language`; `general/focus`, `general/notes` and `general/maps` → `features/focus`, `features/notes` and `features/maps` (settings-regroup). An address with the anchor of an earlier page (`/settings/integrations#webhooks`, `/settings/general#date-time-heading`) SHALL open the page that now holds the anchor, scrolled to it. The ids kept (`account`, `general`, `notifications`, `capture`, `integrations`, `data`) SHALL keep opening the section of that id.

#### Scenario: Old General link
- **WHEN** a user opens a bookmark to `/settings/general`
- **THEN** the Tasks overview is shown with the start view, priorities, completing tasks and keyboard rows, and the address stays `/settings/general`

#### Scenario: Old Account link
- **WHEN** a user opens `/settings/account`
- **THEN** the Account overview is shown with the profile, security, recent activity and encryption rows

#### Scenario: Old Security link
- **WHEN** a user opens a bookmark to `/settings/security`
- **THEN** Account → Security is shown, the address bar reads `/settings/account/security`, and pressing back leaves Settings

#### Scenario: Old Preferences link
- **WHEN** a user opens `/settings/preferences`
- **THEN** the General section is shown and the address reads `/settings/general`

#### Scenario: Old anchor
- **WHEN** a user opens `/settings/general#date-time-heading`
- **THEN** Account → Language and region is shown with the Date and time card focused, and the address reads `/settings/account/language`

#### Scenario: Old Features link
- **WHEN** a user opens a bookmark to `/settings/general/features`
- **THEN** the feature switches are shown, the address reads `/settings/features/all`, and pressing back leaves Settings

#### Scenario: Old Focus timer link
- **WHEN** a user opens a bookmark to `/settings/general/focus`
- **THEN** Features → Focus timer is shown and the address reads `/settings/features/focus`

### Requirement: Settings sub-pages
A section whose content runs long SHALL be an overview of sub-pages, each at `/settings/<section>/<page>`: Account (Profile, Security, Language and region, Invitations), Appearance (Theme and density, Sidebar, Task details), Tasks (Start view and briefing, Priorities, Completing tasks, Keyboard), Features (Features, Focus timer, Notes, Maps), Notifications (Reminders, Push notifications, Delivery channels, Weekly digest), Capture (Quick add, Voice capture, Bookmarklet and extension, Email to task), Integrations (Calendar apps (CalDAV), Calendar feeds, Issues, Webhooks, API tokens, Assistant, AI assistants (MCP)), People (Users and invitations, Access policies, Single sign-on) and Server (Backups, Attachments, Outgoing email, Branding, Maps, Automations, Speech to text, Audit log; on a hosted service Download your data, Branding, Maps, Automations and Audit log). The overview SHALL list one row per sub-page the viewer may see, at least 44 px tall, with its icon, its name and, where the server or the device can say it, its state in a word or a number ("On", "Off", "2", "None", "Two-factor off"), as flat rows between hairlines inside a navigation landmark named after the section. A state that the sub-page shows in the warning or danger tone SHALL be shown in the same tone on the overview row. States SHALL load together when the overview opens and SHALL be left out offline or when the server refuses them. A section of which the viewer sees only one sub-page SHALL be that page, without an overview. An unknown or hidden sub-page id SHALL open the section's overview and replace the address. Sub-pages are client screens and open offline like sections.

#### Scenario: Integrations overview
- **WHEN** the owner with two webhooks and calendar feeds off opens `/settings/integrations`
- **THEN** the page lists Calendar apps (CalDAV), Calendar feeds, Issues, Webhooks, API tokens, Assistant and AI assistants (MCP), the Webhooks row reads "2" and the Calendar feeds row reads "Off", and no card of those pages is on the overview

#### Scenario: Opening a sub-page
- **WHEN** the user activates the Webhooks row
- **THEN** the address becomes `/settings/integrations/webhooks` and the page shows the Webhooks settings with "Webhooks" as its title

#### Scenario: Overview offline
- **WHEN** a user opens `/settings/integrations` without a network connection
- **THEN** every row is listed and opens its page, and no row shows a state

#### Scenario: Admin's People
- **WHEN** an admin opens `/settings/people`
- **THEN** the users and members are shown on the People page itself, with no overview, and `/settings/people/access-policies` opens the same page

#### Scenario: Unknown sub-page
- **WHEN** a user opens `/settings/integrations/nonsense`
- **THEN** the Integrations overview is shown and the address becomes `/settings/integrations`

#### Scenario: Appearance pages
- **WHEN** a user opens `/settings/appearance`
- **THEN** the page lists Theme and density, Sidebar and Task details, and Task details opens `/settings/appearance/task-details` with the "Open tasks" row

#### Scenario: Warning on the overview
- **WHEN** the owner of a server where no backup has run and outgoing email is not configured opens `/settings/server`
- **THEN** the Backups and Outgoing email rows show their state with a warning dot, and the other rows keep the neutral style

#### Scenario: General overview lists Features
- **WHEN** a user opens `/settings/general`
- **THEN** the overview lists Start view and briefing, Priorities, Completing tasks and Keyboard, and Focus timer, Notes and Maps are rows of the Features overview

### Requirement: Features page
Features SHALL be a section of its own at `/settings/features`, in the How you work group after Tasks, with the `sliders-horizontal` icon; its first page, All features at `/settings/features/all`, SHALL list every switchable feature once, as setting rows, in three groups: Planning (Calendar, Routines, Reviews, Objectives while Reviews is on, Goals, Time sectors), Work (Focus, Time tracking, Energy levels, Billing, with Billing snippets under it while Billing is on, Locations) and Notes and habits (Notes, Habits, Unlinked mentions, Formatting button). Each feature row SHALL show the feature's icon, its name, its one-line description ending in a "Learn more" link, in the line's colour, that opens the feature's guide beside the page (screen id `features/<feature>`), and its switch. The rows of the workspace features (Notes, Calendar, Routines, Reviews, Focus, Time tracking, Locations) SHALL show and write the current workspace's switch (the default workspace's in All workspaces), with the workspace rules: only the owner and admins change it, online and not on the demo; a row the user cannot change SHALL have its switch disabled and say "Set by the workspace owner", and while offline one line at the top SHALL say that turning those on needs a connection. The Habits row SHALL be on when the workspace allows Habits and the user's Habits preference is on; turning it on SHALL also turn the workspace's Habits switch on when it was off, for the owner and admins online, and turning it off SHALL change only the user's preference. The other switches SHALL save the user's synced preference at once, offline included, and keep its data. How you work in Account → Profile SHALL keep the method choices and the start guide, and SHALL link to this section with one row. The section SHALL open offline.

#### Scenario: Workspace switches first
- **WHEN** a new account opens `/settings/features`
- **THEN** the workspace switches are rows among the others in the groups Planning, Work, and Notes and habits, with no separate workspace group, Habits appears in one row only, Calendar is on, and Notes, Routines, Reviews, Focus, Time tracking, Locations and Habits are off

#### Scenario: Rows in order
- **WHEN** the user opens `/settings/features` in a workspace with every feature on
- **THEN** Planning lists Calendar, Routines, Reviews, Objectives, Goals and Time sectors, Work lists Focus, Time tracking, Energy levels, Billing (with Billing snippets under it while Billing is on) and Locations, and Notes and habits lists Notes, Habits, Unlinked mentions and Formatting button, in that order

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

### Requirement: Settings search
The settings search field SHALL be on the settings list and on every Settings page. The index of settings SHALL be built from the settings copy table and the section table, so that every settings row is in it and findable by any word in its label, its keywords, its description, its section name or its page name. A query SHALL match a row when every word of the query starts a word in one of those fields. Results SHALL be ranked by the best field each query word matches, in this order: a label word that starts with the query word, a label that contains it, a keyword, a description, then a section or page name; ties keep the order of the sections. While the query is not empty, the results SHALL replace the page content at full width, each with its label, its path ("Section › Page") and its one-line description. Enter on a result SHALL open the sub-page (or section) holding the row, scrolled to the row with the row focused and tinted for a moment (a colour change only, so it holds under reduced motion). Up and Down SHALL move through the results, and Escape SHALL clear the query first. A query with no match SHALL show "No setting matches" with the query and four suggested queries, each of which shows results. The same index SHALL feed the command palette.

#### Scenario: Find a row
- **WHEN** the user types "week" in the settings search
- **THEN** "Week starts on" is the first result, shown as "Account › Language and region", and Enter opens Account → Language and region with that row focused and tinted

#### Scenario: Find a row by a keyword
- **WHEN** the user types "smtp" in the settings search
- **THEN** "Outgoing email" is listed as "Server › Outgoing email" and opens `/settings/server/outgoing-email`

#### Scenario: Several words
- **WHEN** the user types "two factor"
- **THEN** the two-factor rows under Account → Security are listed before any row that only matches one of the words

#### Scenario: Results take the page
- **WHEN** the user types "backup" on `/settings/general`
- **THEN** the page content is replaced by the results at full width, the navigation pane still shows the sections, and clearing the query shows the General page again

#### Scenario: No match
- **WHEN** the user types "zzz"
- **THEN** the page shows "No setting matches "zzz"" and the suggested queries "time zone", "password", "backup" and "notifications", and choosing "password" lists its results

#### Scenario: Keyboard
- **WHEN** a keyboard user types "passkey" and presses Down, then Enter
- **THEN** the second result is opened, or the first if there is only one, and Escape before Enter clears the query and returns focus to the pane

#### Scenario: Every row is findable
- **WHEN** the settings test runs the label of each settings copy row as a query
- **THEN** each row is among the results, and a row whose page has no anchor fails the test naming the row

#### Scenario: From the palette
- **WHEN** the user types "passkey" in the command palette
- **THEN** "Account › Security › Passkeys" is listed and opens Account → Security at the passkeys row
