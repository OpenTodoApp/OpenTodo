## MODIFIED Requirements

### Requirement: Settings sections and routes
Settings SHALL be split into sections at `/settings/<id>`: `account`, `workspaces`, `appearance`, `general`, `features`, `language`, `notifications`, `capture`, `about`, `integrations`, `data`, `people` and `server`, and sections with sub-pages SHALL have them at `/settings/<section>/<page>`. From 1024 px wide `/settings` SHALL open the Settings home (see "Settings overview") and below it SHALL show the section list; `/settings/import` SHALL keep the import screen. An unknown section SHALL open the first visible section. Sections are client screens and open offline; rows that need the server show their offline state inside the section.

#### Scenario: Deep link
- **WHEN** a signed-in user opens `/settings/integrations` directly or reloads it
- **THEN** the Integrations section is shown with its calendar apps, webhooks, API tokens, MCP and assistant pages

#### Scenario: Back and forward
- **WHEN** a user opens General, then Integrations, then presses the browser's back button
- **THEN** General is shown again, and forward returns to Integrations

#### Scenario: Unknown section
- **WHEN** a user opens `/settings/nonsense`
- **THEN** the Account section is shown and the address becomes `/settings/account`

#### Scenario: Back from linking a provider
- **WHEN** a user finishes linking a single sign-on identity from Linked accounts
- **THEN** the browser returns to `/settings/account/security` and the Linked accounts row confirms the link

#### Scenario: Import keeps its address
- **WHEN** a user opens `/settings/import`
- **THEN** the import screen opens as before, and its back link leads to the Data section

#### Scenario: Offline section
- **WHEN** a user opens `/settings/account/security` without a network connection
- **THEN** the page opens, and each row that needs the server shows that it needs a connection instead of stale or empty data

### Requirement: Settings groups
The section list SHALL show sections in this order and in these groups. You: Account, Workspaces, Appearance. App: General, Features, Language and region, Notifications, Capture, About. Data: Integrations, Data. Server: People, Server. Groups SHALL be labelled headings, a group with no visible section SHALL be omitted, and each group's list SHALL be exposed to assistive technology under its heading.

#### Scenario: Group headings for screen readers
- **WHEN** a screen reader user moves through the list
- **THEN** each group is announced by its heading before its section links, and the Server group is absent for a member

#### Scenario: Owner order
- **WHEN** the owner opens the list
- **THEN** the thirteen sections appear in the four groups in the stated order

### Requirement: Account and General section contents
Account SHALL hold profile and how you work (Profile), the session, password, two-factor, passkeys and linked accounts (Security), recent activity, and encryption; General SHALL hold the start view and the briefing (one synced "Show the briefing" switch, the same preference as the day pages' Hide briefing, screen id `settings/briefing`), keyboard, Focus (the timer mode and lengths, auto-start, the break reminder and the sound of OpenSpec change `focus-mode`, screen id `settings/focus`), and maps; Features SHALL be a section of its own (see "Features page"); Language and region SHALL hold the language, date and time, and the calendar grid.

#### Scenario: Where a setting lives
- **WHEN** the user looks for passkeys, for the date and time format and for the Habits switch
- **THEN** passkeys are found on Account → Security, date and time on Language and region → Date and time, and the Habits switch on Features

#### Scenario: Focus settings
- **WHEN** the user looks for the Pomodoro work length or the break reminder
- **THEN** both are found in the Focus card of General → Focus timer, and its Help link opens the focus guide

#### Scenario: Briefing switch
- **WHEN** the user searches settings for "briefing"
- **THEN** "Show the briefing" is listed under General, and its card says the choice applies on all the user's devices

### Requirement: Legacy settings addresses
Addresses of earlier layouts SHALL open the section or sub-page that now holds their content and replace the address without adding a history entry: `security` → `account/security`; `encryption` → `account/encryption`; `activity` → `account/activity`; `preferences` → `general`; `projects` → `data`; `ai` → `integrations/assistant`; `admin` → `people`; `access` → `people/access-policies`; `backups` → `server/backups`; `general/features` → `features`. An address with the anchor of an earlier page (`/settings/integrations#webhooks`, `/settings/general#date-time-heading`) SHALL open the page that now holds the anchor, scrolled to it. The ids kept (`account`, `general`, `notifications`, `capture`, `integrations`, `data`) SHALL keep opening the section of that id.

#### Scenario: Old General link
- **WHEN** a user opens a bookmark to `/settings/general`
- **THEN** the General overview is shown with the start view, keyboard, focus timer and maps rows, and the address stays `/settings/general`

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
- **THEN** Language and region → Date and time is shown with the Date and time card focused, and the address reads `/settings/language/date-time`

#### Scenario: Old Features link
- **WHEN** a user opens a bookmark to `/settings/general/features`
- **THEN** the Features section is shown, the address reads `/settings/features`, and pressing back leaves Settings

### Requirement: Settings sub-pages
A section whose content runs long SHALL be an overview of sub-pages, each at `/settings/<section>/<page>`: Account (Profile, Security, Recent activity, End-to-end encryption), Appearance (Theme and density, Sidebar, Task details), General (Start view and briefing, Keyboard, Focus timer, Priorities, Tasks, Notes, Maps), Language and region (Language, Date and time, Calendar grid), Notifications (Reminders, Push notifications, Delivery channels, Weekly digest), Capture (Quick add, Voice capture, Bookmarklet and extension, Email to task), Integrations (Calendar apps (CalDAV), Calendar feeds, Issues, Webhooks, API tokens, Assistant, AI assistants (MCP)), People (Users and invitations, Access policies, Single sign-on) and Server (Backups, Attachments, Outgoing email, Branding, Maps, Automations, Speech to text, Audit log; on a hosted service Download your data, Branding, Maps, Automations and Audit log). The overview SHALL list one row per sub-page the viewer may see, at least 44 px tall, with its icon, its name and, where the server or the device can say it, its state in a word or a number ("On", "Off", "2", "None", "Two-factor off"), as flat rows between hairlines inside a navigation landmark named after the section. A state that the sub-page shows in the warning or danger tone SHALL be shown in the same tone on the overview row. States SHALL load together when the overview opens and SHALL be left out offline or when the server refuses them. A section of which the viewer sees only one sub-page SHALL be that page, without an overview. An unknown or hidden sub-page id SHALL open the section's overview and replace the address. Sub-pages are client screens and open offline like sections.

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
- **THEN** the overview has no Features row and Maps is its last row, because Features is the section after General

### Requirement: Features page
Features SHALL be a section of its own at `/settings/features`, one page without sub-pages, in the App group after General, with the `sliders-horizontal` icon. It SHALL list the personal feature switches in two groups: Planning (Habits, Goals, Objectives, Time sectors) and Tasks and notes (Energy levels, Billing, with Billing snippets under it while Billing is on, Unlinked mentions, Formatting button). Each feature row SHALL show the feature's icon, its name, its one-line description ending in a "Learn more" link, in the line's colour, that opens the feature's guide beside the page (screen id `features/<feature>`), and its switch. Each switch SHALL save at once and keep its synced preference and its data, and a feature the workspace has switched off SHALL have no row. How you work in Account → Profile SHALL keep the method choices and the start guide, and SHALL link to this section with one row. The section SHALL open and save offline.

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
