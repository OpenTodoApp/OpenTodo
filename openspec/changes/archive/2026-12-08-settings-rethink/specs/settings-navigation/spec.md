# Spec Delta

## ADDED Requirements

### Requirement: Settings home needs attention
The Settings home SHALL show a "Needs attention" strip above its group cards, listing the items the owner or the user must act on. The items SHALL be read only from state the client already holds for the session, and each SHALL link to its row. The strip SHALL be hidden when it has no items, and offline.

#### Scenario: Items listed
- **WHEN** the owner opens the Settings home online, and outgoing email is not configured and two-factor is off
- **THEN** the strip lists both items, each linked to its row, and the group cards follow it

#### Scenario: Which items count
- **WHEN** a server has backups configured and no backup run, the owner has push off for this device, and the other items are fine
- **THEN** the strip lists the backup item and the push item and no others

#### Scenario: Nothing to do
- **WHEN** a user with two-factor on and push on for this device opens the Settings home
- **THEN** no strip is shown and the group cards are the first thing on the page

#### Scenario: Offline
- **WHEN** the user opens the Settings home without a network connection
- **THEN** the strip is hidden and the group cards open their sections as usual

### Requirement: Features page
General SHALL have a Features sub-page at `/settings/general/features` that lists the feature switches, one row each, and each row SHALL save at once and keep its synced preference and its data. How you work in Account → Profile SHALL keep the method choices and the start guide, and SHALL link to this page with one row. The page SHALL open and save offline.

#### Scenario: Rows in order
- **WHEN** the user opens General → Features
- **THEN** the rows are Habits, Time sectors, Objectives, Energy levels, Billing (with Billing snippets under it while Billing is on), Unlinked mentions and Formatting button, in that order

#### Scenario: Habits switch on the Features page
- **WHEN** the user turns Habits on at General → Features
- **THEN** the synced `habits` preference becomes `on`, and the Habits screen is offered as the habits capability specifies

#### Scenario: How you work after the move
- **WHEN** the user opens How you work in Account → Profile
- **THEN** the three method choices, the daily focus style, the bento order and the start guide are shown, no feature switch is shown, and one row links to General → Features

#### Scenario: Old anchor
- **WHEN** a user opens `/settings/account/profile#habits`
- **THEN** the Features page opens with the Habits row in view

#### Scenario: Offline switch
- **WHEN** the device is offline and the user turns Time sectors on at General → Features
- **THEN** the switch shows On at once, and the preference reaches the other devices on the next sync

## MODIFIED Requirements

### Requirement: Settings sections and routes
Settings SHALL be split into sections at `/settings/<id>`: `account`, `workspaces`, `appearance`, `general`, `language`, `notifications`, `capture`, `about`, `integrations`, `data`, `people` and `server`, and sections with sub-pages SHALL have them at `/settings/<section>/<page>`. From 1024 px wide `/settings` SHALL open the Settings home (see "Settings overview") and below it SHALL show the section list; `/settings/import` SHALL keep the import screen. An unknown section SHALL open the first visible section. Sections are client screens and open offline; rows that need the server show their offline state inside the section.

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

### Requirement: Settings overview
There SHALL be no separate overview page of sections. Below 1024 px wide the section list (profile card, search field, grouped sections with icon, name and one-line description, the free-software footer) SHALL be the whole screen, where each entry is a link at least 44 px tall that opens its section as a page, and that list SHALL NOT show a section's sub-pages. From 1024 px wide the list SHALL be a navigation pane of 240 px beside the page, its controls starting at the page gutter (see app-shell "One page rhythm"), separated from it by a hairline: the search field showing its `/` key, the group labels, and one 30 px row per section with its icon and name, the current one on the selected surface; the pane SHALL NOT repeat the profile card, the descriptions or the footer. From 1024 px wide, `/settings` SHALL open the Settings home: a "Needs attention" strip (see "Settings home needs attention") and one card per group (You, App, Data, Server) that lists that group's sections with the state word each section shows. From 1024 px wide, when the open section has more than one sub-page this viewer may see, those sub-pages SHALL be listed directly under that section as further 30 px rows, indented, each with its icon and its name, linking to `/settings/<section>/<page>`. The section row SHALL still open the section's overview. A section with no sub-pages, and a section this viewer sees as a single page, SHALL list no rows under it. A name that does not fit its row SHALL be truncated visually and the row's accessible name SHALL be the full name. The pane SHALL keep scrolling inside itself. Pressing `/` on a Settings page outside a text field SHALL focus the search field.

#### Scenario: Phone overview
- **WHEN** a member opens `/settings` on a 390 px wide screen
- **THEN** they see the profile card, the search field, the groups You, App and Data with their sections as tappable rows, no Server group, no sub-pages under any section, and the footer line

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

### Requirement: Account and General section contents
Account SHALL hold profile and how you work (Profile), the session, password, two-factor, passkeys and linked accounts (Security), recent activity, and encryption; General SHALL hold the start view and the briefing (one synced "Show the briefing" switch, the same preference as the day pages' Hide briefing, screen id `settings/briefing`), keyboard, Focus (the timer mode and lengths, auto-start, the break reminder and the sound of OpenSpec change `focus-mode`, screen id `settings/focus`), maps, and Features (the feature switches listed in "Features page", screen id `settings/features`); Language and region SHALL hold the language, date and time, and the calendar grid.

#### Scenario: Where a setting lives
- **WHEN** the user looks for passkeys, for the date and time format and for the Habits switch
- **THEN** passkeys are found on Account → Security, date and time on Language and region → Date and time, and the Habits switch on General → Features

#### Scenario: Focus settings
- **WHEN** the user looks for the Pomodoro work length or the break reminder
- **THEN** both are found in the Focus card of General → Focus timer, and its Help link opens the focus guide

#### Scenario: Briefing switch
- **WHEN** the user searches settings for "briefing"
- **THEN** "Show the briefing" is listed under General, and its card says the choice applies on all the user's devices

### Requirement: Settings sub-pages
A section whose content runs long SHALL be an overview of sub-pages, each at `/settings/<section>/<page>`: Account (Profile, Security, Recent activity, End-to-end encryption), Appearance (Theme and density, Sidebar, Task details), General (Start view and briefing, Keyboard, Focus timer, Maps, Features), Language and region (Language, Date and time, Calendar grid), Notifications (Reminders, Push notifications, Delivery channels, Weekly digest), Capture (Quick add, Voice capture, Bookmarklet and extension, Email to task), Integrations (Calendar apps (CalDAV), Calendar feeds, Issues, Webhooks, API tokens, Assistant, AI assistants (MCP)), People (Users and invitations, Access policies, Single sign-on) and Server (Backups, Attachments, Outgoing email, Branding, Maps, Automations, Speech to text, Audit log; on a hosted service Download your data, Branding, Maps, Automations and Audit log). The overview SHALL list one row per sub-page the viewer may see, at least 44 px tall, with its icon, its name and, where the server or the device can say it, its state in a word or a number ("On", "Off", "2", "None", "Two-factor off"), as flat rows between hairlines inside a navigation landmark named after the section. A state that the sub-page shows in the warning or danger tone SHALL be shown in the same tone on the overview row. States SHALL load together when the overview opens and SHALL be left out offline or when the server refuses them. A section of which the viewer sees only one sub-page SHALL be that page, without an overview. An unknown or hidden sub-page id SHALL open the section's overview and replace the address. Sub-pages are client screens and open offline like sections.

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
- **THEN** the overview lists Features as one row after Maps, with the number of switches on as its state word

### Requirement: Settings search
The settings search field SHALL be on the settings list and on every Settings page. The index of settings SHALL be built from the settings copy table and the section table, so that every settings row is in it and findable by any word in its label, its keywords, its description, its section name or its page name. A query SHALL match a row when every word of the query starts a word in one of those fields. Results SHALL be ranked by the best field each query word matches, in this order: a label word that starts with the query word, a label that contains it, a keyword, a description, then a section or page name; ties keep the order of the sections. While the query is not empty, the results SHALL replace the page content at full width, each with its label, its path ("Section › Page") and its one-line description. Enter on a result SHALL open the sub-page (or section) holding the row, scrolled to the row with the row focused and tinted for a moment (a colour change only, so it holds under reduced motion). Up and Down SHALL move through the results, and Escape SHALL clear the query first. A query with no match SHALL show "No setting matches" with the query and four suggested queries, each of which shows results. The same index SHALL feed the command palette.

#### Scenario: Find a row
- **WHEN** the user types "week" in the settings search
- **THEN** "Week starts on" is the first result, shown as "Language and region › Date and time", and Enter opens Language and region → Date and time with that row focused and tinted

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
