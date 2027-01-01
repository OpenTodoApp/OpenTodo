# settings-navigation Specification

## Purpose
How the Settings screen is organised: an overview that lists sections, one page per section at `/settings/<section>`, a side list on wide screens and a back link on phones, role-based visibility that matches the panels, per-section demo notes, and Help links that keep their screen ids. It changes where settings appear, never what they do.

## Requirements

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

### Requirement: Section page layout
A section page SHALL use the compact page header. From 1024 px wide the header SHALL show a breadcrumb, a "Settings" link to the Settings home (`/settings`) then the section's name as the page heading (on a sub-page, the section as a link then the page's name as the heading), with Help at the right; under it the navigation pane SHALL sit beside the page with the current section marked `aria-current="page"` when that section's overview is open and `aria-current="true"` when one of its sub-pages is open, and on a sub-page that sub-page's row SHALL be marked `aria-current="page"`. The page SHALL start with a page head: the section's or sub-page's name as a 22 px title (from 1024 px), then its lead line, which says in one sentence what the page is for, then its scope line when the page's settings do not apply to the viewer's account alone, then its status and primary action when it has them. The lead line and the scope line SHALL also be shown below 1024 px, where the title stays in the page header. The layout SHALL be the same for every section and sub-page. Below 1024 px the page header SHALL carry a back action to the level above. On navigation, focus SHALL move to the section heading. Every control SHALL stay reachable by keyboard.

#### Scenario: Desktop section
- **WHEN** a user opens `/settings/data` on a 1200 px wide screen
- **THEN** the grouped section list is shown beside the Data sections with group headings, an icon per section, and Data marked as the current page

#### Scenario: Phone section
- **WHEN** a user opens `/settings/data` on a 390 px wide screen
- **THEN** the page header has a back action to the list, no section list is shown beside the content, and the page starts with its lead line

#### Scenario: Focus after navigation
- **WHEN** a keyboard user activates the Notifications entry
- **THEN** focus is on the "Notifications" heading of the new page

#### Scenario: Breadcrumb and title
- **WHEN** a user opens `/settings/notifications` on a 1440 px wide screen
- **THEN** the header reads "Settings › Notifications" with Help at its right, "Settings" opens the Settings home at `/settings`, and the page starts with the 22 px title "Notifications" and the line saying what the section holds

#### Scenario: Current sub-page in the pane
- **WHEN** a user opens `/settings/integrations/webhooks` on a 1280 px wide screen
- **THEN** the Webhooks row under Integrations is marked `aria-current="page"` and the Integrations row is marked `aria-current="true"`

#### Scenario: Sub-page lead line
- **WHEN** a user opens `/settings/integrations/webhooks` on a 1280 px wide screen
- **THEN** the title "Webhooks" is followed by one line saying that webhooks send a signed request to an address when tasks and projects change, and no section heading below repeats "Webhooks"

#### Scenario: Server scope
- **WHEN** the owner opens `/settings/server/outgoing-email` on a 1280 px or a 390 px wide screen
- **THEN** the page head says that the setting applies to everyone on this server, before any row

#### Scenario: Device scope
- **WHEN** a user opens `/settings/language/calendar`
- **THEN** the page head says that these settings apply to this device only

### Requirement: Sections follow the user's role
Each row SHALL be shown to the same roles as before. People (users, invitations, members, access policies, single sign-on) SHALL be listed to the owner and admins; access policies and single sign-on inside it, and the Server section (backups, attachments, outgoing email, audit log), SHALL be shown to the owner only. Opening a section the role does not see SHALL open the first visible section.

#### Scenario: Member and administration
- **WHEN** a member opens `/settings/people`
- **THEN** the Account section is shown and the list has no People or Server entry

#### Scenario: Admin sees administration
- **WHEN** an admin opens Settings
- **THEN** the list shows People with users, invitations and members only, and no Server entry

#### Scenario: Owner-only backups
- **WHEN** the owner opens Settings
- **THEN** the list shows People with access policies and single sign-on, and Server with backups, attachments, outgoing email and the audit log

#### Scenario: Owner-only audit log
- **WHEN** an admin opens `/settings/server`
- **THEN** the Account section is shown and no audit log and no Outgoing email card is reachable anywhere in Settings

### Requirement: Outgoing email card on the Server page
The Outgoing email card SHALL be the Outgoing email page of Server, listed between Attachments and Branding, and its state (configured or not, the server and From address, the last test) SHALL read as a badge and text beside its row's label; the Server overview SHALL show "On" for it once it is configured.

#### Scenario: Owner sees outgoing email
- **WHEN** the owner opens `/settings/server`
- **THEN** the Outgoing email row is listed after Attachments and before Branding, the list describes Server as backups, attachments, outgoing email, branding, maps, automations, speech to text and the audit log, and searching Settings for "SMTP" or "outgoing email" opens `/settings/server/outgoing-email` at that card

### Requirement: Demo instance sections
On a demo instance every section and sub-page SHALL be listed and every row shown; rows the demo refuses SHALL have their controls disabled with one demo note at the top of the page naming them: on an overview, everything its pages refuse; on a sub-page, what that page refuses. The note SHALL be one line, "Demo instance: {features} are disabled here.", followed by a Learn more link that opens the demo part of the getting-started guide, which says that the sandbox is private, deleted after 2 hours of inactivity and every night, and that running your own server takes one container. No section or page SHALL be hidden or replaced by a note.

#### Scenario: Integrations on the demo
- **WHEN** a sandbox opens `/settings/integrations` and then `/settings/integrations/webhooks`
- **THEN** the overview starts with the demo note naming calendar apps, calendar feeds, webhooks, API tokens, the assistant and AI assistants, and the Webhooks page starts with a note naming webhooks, its card visible with disabled controls

#### Scenario: General on the demo
- **WHEN** a sandbox opens the pages of General and then `/settings/capture/browser`
- **THEN** start view, calendar and keyboard settings work as on any server, and the bookmarklet works without a note, while `/settings/capture/email` shows email to task disabled under the note

#### Scenario: Security on the demo
- **WHEN** a sandbox opens `/settings/account/security`
- **THEN** the page starts with the demo note naming password and two-factor authentication, passkeys and linked accounts, those rows are visible with disabled controls, and signing out of the device works

#### Scenario: Demo note is one line
- **WHEN** a sandbox opens `/settings/account` on a 1200 px wide screen
- **THEN** the note reads "Demo instance: password and two-factor authentication, passkeys, linked accounts and end-to-end encryption are disabled here. Learn more", the overview rows follow it at once, and Learn more opens the "Try the demo" section of the getting-started guide beside the page

### Requirement: Help links name the same screens
Every Settings panel SHALL keep its Help link and screen id (`settings/...`) wherever it now lives, so contextual help opens the same guide section. Screen ids SHALL NOT depend on the interface language. The user guide SHALL describe Settings by section, and UI text naming a place in Settings SHALL use the section path in the active language (OpenSpec `localization`), for example "Settings → Security → Two-factor authentication".

#### Scenario: Help from a section
- **WHEN** a user opens Help on the Webhooks panel in the Integrations section
- **THEN** the webhooks guide opens beside the section, which stays as it was

#### Scenario: Moved panel keeps its screen id
- **WHEN** a user opens Help on the Two-factor authentication panel in the Security section
- **THEN** the guide section for screen `settings/two-factor` opens, as it did from Account

#### Scenario: Outgoing email help
- **WHEN** something opens contextual help for screen `settings/outgoing-email`
- **THEN** the Server guide opens at its Server section, which describes the Outgoing email card

#### Scenario: Section path in German
- **WHEN** the language is German and a message points the user to the two-factor settings
- **THEN** it reads `Einstellungen → Sicherheit → Zwei-Faktor-Authentifizierung`, and the Help link on that panel still opens the section for `settings/two-factor`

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

### Requirement: Panel cards and rows
Each Settings section SHALL appear as a flat section with the fixed anatomy of the design system: heading, one line of description, rows; a page with a single section SHALL show no heading for it. Individual settings SHALL be rows with label and description on one side and the control on the other, divided by hairlines, state shown as a status dot with its word beside the label. A state that keeps a feature from working or leaves people without a way back in (no backup has run, outgoing email not configured, two-factor off, a delivery failing) SHALL use the warning or danger tone; a feature simply switched off SHALL use the off tone. A section's or row's description SHALL be one sentence of at most 90 characters in English (the "Settings copy" requirement); a section whose guide section says more SHALL end its line with a "Learn more" link that opens contextual help at the section's screen id beside the page, without a reload and without losing what the user entered. Below 640 px each row SHALL stack its control under its label, except a row whose only control is a switch, which SHALL keep the switch at the end of the label's line. No row or section SHALL scroll sideways at 320 px wide. Native select controls SHALL be styled as the design-system select, and controls in a row SHALL use the small control size.

#### Scenario: Wide row layout
- **WHEN** a user opens `/settings/general` on a 1200 px wide screen
- **THEN** the start view setting shows its label and description on the left and its control on the right, between hairlines, inside the General page, separated from neighbouring sections by visible space

#### Scenario: Narrow row layout
- **WHEN** the same section is opened on a 320 px wide screen
- **THEN** every control other than a switch sits below its label and the page has no horizontal scroll

#### Scenario: Switch row on a phone
- **WHEN** a user opens `/settings/general/keyboard` on a 390 px wide screen
- **THEN** each switch sits at the end of its label's line, the description wraps under the label, and the switch keeps a 44 px touch target

#### Scenario: One line per card
- **WHEN** a user opens `/settings/account` on a 1200 px wide screen
- **THEN** the Two-factor authentication section reads "A six-digit code from an authenticator app after your password. Learn more" on one line under its heading, and the recovery-code and passkey explanations are in the guide section Learn more opens, not on the page

#### Scenario: Learn more keeps the page
- **WHEN** a user has typed a new webhook address in the Webhooks card and activates its Learn more link
- **THEN** the webhooks guide opens beside the section, the typed address is still in the field, and closing Help returns focus to the Learn more link

#### Scenario: Learn more offline
- **WHEN** the installed app is offline and the user activates Learn more on the Backups card
- **THEN** the guide section opens from the precached Help bundle

#### Scenario: State as a dot
- **WHEN** a user with push on for this device opens `/settings/notifications`
- **THEN** the push row shows a green dot and the word "On" beside its label, not a coloured pill

#### Scenario: Blocking state in the warning tone
- **WHEN** the owner of a server without outgoing email opens `/settings/server/outgoing-email`
- **THEN** the mail server row shows a warning dot with "Not configured", not the off tone

### Requirement: State-first panel summaries
A panel whose feature has state SHALL lead with a summary of that state, taken only from data the app already holds or fetches for that panel, before any action. Examples: two-factor on or off with recovery codes left, the number of passkeys with each one's last use, push on or off for this device, and the last backup run with its outcome. A summary that needs the server SHALL show the panel's offline state instead of a guess.

#### Scenario: Two-factor summary
- **WHEN** a user with two-factor enabled and 7 recovery codes left opens Security
- **THEN** the Two-factor authentication card first reads that it is on with 7 of 10 recovery codes left, before its actions

#### Scenario: Few recovery codes
- **WHEN** the same user has 2 recovery codes left
- **THEN** the summary carries a warning badge and a visible action to generate new codes

#### Scenario: Summary offline
- **WHEN** the user opens Security offline
- **THEN** the Two-factor card states that it needs a connection and shows no on or off state

### Requirement: Forms open from actions
Multi-step or multi-field forms in Settings (change password, two-factor enrolment, new API token, new app password, new webhook, new invitation, single sign-on configuration) SHALL be closed by default and SHALL open from a clearly labelled action in a dialog or an inline expansion. Closing without saving SHALL discard the draft and return focus to the action that opened it.

#### Scenario: Change password
- **WHEN** a user opens Security
- **THEN** no password fields are visible until they activate "Change password", which opens the form with focus on its first field

#### Scenario: Cancel returns focus
- **WHEN** the user presses Escape in the new token dialog
- **THEN** the dialog closes without creating a token and focus returns to the "New token" button

### Requirement: Settings lists and empty states
Lists in Settings (passkeys, remembered browsers, linked identities, API tokens, app passwords, webhooks, invitations, users, backup runs, activity events) SHALL show one row per item with its name, its key metadata such as created and last used, and its actions in a per-row menu reachable by keyboard. An empty list SHALL show what the feature is for and its primary action instead of a blank area.

#### Scenario: Passkey row
- **WHEN** a user with two passkeys opens Security
- **THEN** each passkey is a row with its name, when it was created and last used, and a menu with Rename and Remove

#### Scenario: No tokens yet
- **WHEN** a user without API tokens opens Integrations
- **THEN** the API tokens card explains what tokens are for and offers "New token" instead of an empty list

### Requirement: Destructive actions confirm in a dialog
Destructive actions in Settings (for example disabling two-factor, removing a passkey, revoking a token, deleting a user, resetting encryption, signing out) SHALL be styled as dangerous, SHALL be placed after the card's other actions, and SHALL ask for confirmation in an in-app dialog that names what will be lost. The dialog SHALL default focus to Cancel, never to the destructive button.

#### Scenario: Revoke token
- **WHEN** a user chooses Revoke on an API token
- **THEN** a dialog names the token and says scripts using it will stop working, focus is on Cancel, and the token is revoked only after the user confirms

#### Scenario: Sign out
- **WHEN** a user activates Sign out in the Account section
- **THEN** a dialog explains that the local copy is cleared on this device after unsynced changes upload, and signing out proceeds only after confirmation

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

### Requirement: About section
Settings SHALL have an About section, visible to every account, that shows the server's version while online and a link to the in-app Help, the documentation on the website, the website, the OpenTodo Discord server, the OpenTodo account on X and the source code, a What's new card (OpenSpec `whats-new`), and a Buy Me a Coffee button followed by a quieter text link to sponsor on GitHub Sponsors. The Feedback and problems row SHALL open the "Something isn't working" dialog (OpenSpec `feedback`) rather than the issue list directly. External links SHALL open in a new tab and load nothing into the app; they SHALL be shown offline too, since they are part of the client. The Discord row SHALL be found by the settings search under "discord", "community" and "chat". The X row SHALL be labelled Follow on X and SHALL be found under "x" and "twitter". The What's new card SHALL be found under "news", "changelog" and "what's new". The Feedback row SHALL be found under "feedback", "issue" and "bug". For the owner it SHALL also offer to show the welcome note again.

#### Scenario: Member opens About
- **WHEN** a member opens `/settings/about` while online
- **THEN** the page shows "OpenTodo <version>", the What's new card, Open Help, the documentation, website, Discord, Follow on X and GitHub links, the Feedback and problems row, and the coffee button with the GitHub Sponsors link after it, and no welcome note row

#### Scenario: Feedback opens the dialog
- **WHEN** anyone activates Feedback and problems in Settings → About, online or offline
- **THEN** the "Something isn't working" dialog opens and the app has made no request

#### Scenario: Searching for the community
- **WHEN** anyone types "discord" or "community" in the settings search
- **THEN** the About section's Community row is offered and opening it lands on that row

#### Scenario: Searching for the news
- **WHEN** anyone types "news" or "changelog" in the settings search
- **THEN** the What's new card is offered and opening it lands on that card

#### Scenario: Searching for the X account
- **WHEN** anyone types "twitter" or "x" in the settings search
- **THEN** the About section's Follow on X row is offered and opening it lands on that row

#### Scenario: Searching for feedback
- **WHEN** anyone types "bug" or "feedback" in the settings search
- **THEN** the About section's Feedback and problems row is offered and opening it opens the dialog

#### Scenario: Following on X
- **WHEN** anyone activates Follow on X in Settings → About, online or offline
- **THEN** the X account opens in a new tab, and the app has made no request to X before or after the activation

#### Scenario: Owner reopens the welcome note
- **WHEN** the owner chooses Show it again in Settings → About
- **THEN** the welcome note opens, and closing it leaves Settings as it was

### Requirement: Settings copy
Every settings card, row, option and notice SHALL have a label of at most 4 words and at most one line of description: one sentence of at most 90 characters in English for a card, a row or a notice, and at most 60 characters for an option in a choice card. Text beyond the line SHALL live in the guide section the card's Learn more link opens, and a safety warning SHALL keep a one-line pointer on the card. Confirmation dialogs are not descriptions and keep their full consequence text.

#### Scenario: Choice card options
- **WHEN** a user opens the How you work card
- **THEN** Lists only, Companion and Open Loops first each show their label and one line of at most 60 characters, and the two-sentence explanations are in the method guide that "Learn the method" opens

#### Scenario: Safety warning kept as a pointer
- **WHEN** a user opens the Email to task card
- **THEN** the address row still says on one line that anyone who knows the address can add tasks and that a leaked address should be replaced, and the hourly limit and what happens to the old address are in the email guide

#### Scenario: Notice on one line
- **WHEN** a user without outgoing email on their server opens Notifications
- **THEN** the Weekly digest card shows one line saying it needs outgoing email set by the server owner under Settings → Server, with Learn more opening the digest section of the statistics guide

#### Scenario: Owner-only pointer
- **WHEN** a member opens the Calendar apps (CalDAV) card on a server where it is off
- **THEN** the card's status row reads "Ask the server owner to turn it on." and nothing longer

#### Scenario: Dialogs keep their consequence
- **WHEN** a user activates Sign out everywhere
- **THEN** the confirmation dialog still names every consequence in full (every device signed out, remembered browsers forgotten, tokens and app passwords revoked, unsynced changes on other devices lost), while the row above it reads one line

### Requirement: Settings copy lint
The project's checks SHALL fail when an English settings description exceeds its limit, when a label exceeds 4 words, or when a settings card or row is given a literal description instead of an entry of the settings copy table, naming the entry and its length. The lint SHALL run in the web test suite and SHALL NOT replace the translation checks: the entries of the table are ordinary source messages, so the catalog check still reports a missing, stale or malformed translation.

#### Scenario: Description too long
- **WHEN** a change sets a card description of 112 characters in the table
- **THEN** `npm test` fails naming the card and "112 of 90"

#### Scenario: Literal bypasses the table
- **WHEN** a change passes a literal sentence as a card's description in a panel instead of a table entry
- **THEN** `npm test` fails naming the file and line

#### Scenario: Translation missing
- **WHEN** a change adds a card to the table without its Italian entry
- **THEN** `make i18n-check` fails naming the message and the language, and the copy lint passes

#### Scenario: Long translation
- **WHEN** a German entry for a card description is 140 characters
- **THEN** `npm test` fails naming the entry and "140 of 120", since a translation may be at most a third longer than its English line

### Requirement: Settings copy inventory
Every settings card SHALL show the one-line English description listed in the scenarios below in place of its text at the time of this change (length in characters in the "Before" column; "new" marks a card or row added by a change that landed after this change was planned: lean-chrome, calm-rows, day-boundary, sidebar-favourites, focus-mode and discord-community). Rows, options and notices over the limit, and labels over 4 words, are listed with their cards; a label in the "Card" column after "›" is the row's new label when it changed. Cards and rows not listed keep their text, which is already within the limit. The five other shipped languages SHALL carry the same meaning within 120 characters. The account menu in the sidebar footer (quiet-sidebar) and the time-tracking and task-origin changes add no settings card.

#### Scenario: Account cards
- **WHEN** a user opens `/settings/account`
- **THEN** each card reads as follows:

| Card | Before | After |
| --- | --- | --- |
| Profile | no description | no description |
| How you work | 129 | How much the app shows its method, Open Loops. Synced; never changes a task. · Learn the method (the existing link; no Learn more) |
| How you work › Lists only | 52 | OpenTodo as a plain task app, with no method words. |
| How you work › Companion | 85 | Your sidebar as it is; screens name the move they serve. |
| How you work › Open Loops first | 97 | The Loop home first, a sidebar by the Places, a daily check. |
| How you work › Show the start guide again (new, a button) | no description | unchanged; not offered on a demo instance |
| Session | 40 | This device is signed in to your server. |
| Session › Sign out here (was "Sign out of this device", 5 words) | 100 | Clears your tasks from this device after uploading unsynced changes. |
| Session › Sign out everywhere | 102 | Every device, plus your API tokens and app passwords. |
| Password | 107 | Changing it signs out your other sessions; this one stays signed in. · Learn more |
| Two-factor authentication | 196 | A six-digit code from an authenticator app after your password. · Learn more |
| Two-factor authentication › Turn off | 97 / 76 | Required by the server owner for your account, so it cannot be turned off. / Sign-in needs only your password; remembered browsers are forgotten. |
| Passkeys | 173 | Sign in with your fingerprint, face or PIN instead of your password. · Learn more |
| Passkeys › wrong-address notice | 125 | Passkeys will not work at {host}: open the app at {link}, or set {variable} to {url}. |
| Linked accounts | 103 / 89 | Sign in with {name} instead of a password. / Single sign-on is off on this server; your links are kept. · Learn more |
| End-to-end encryption | 133 | Your task text is encrypted on your devices before it syncs. · Learn more |
| Recent activity | 160 | Sign-ins and token changes from the last 90 days; revoke tokens if one is not yours. · Learn more |

#### Scenario: Appearance and General cards
- **WHEN** a user opens `/settings/appearance` and `/settings/general`
- **THEN** each card reads as follows:

| Card | Before | After |
| --- | --- | --- |
| Appearance | 137 | Light or dark, colour and row density, on all your devices. · Learn more |
| Appearance › Density | 110 | Compact tightens rows, headers and the sidebar; touch targets stay full size. |
| Appearance › Rows (new) | 144 | Calm leaves out what the view says and keeps counts quiet; Detailed shows every chip. |
| Sidebar | 137 / 156 | Pick which More destinations sit next to Inbox, Today, Upcoming and Calendar. / Open Loops first arranges the sidebar; these choices apply in the other modes. · Learn more |
| Language | 75 | The language of the app on all your devices. Tasks are not translated. · Learn more |
| Language › load-failure notice | 148 | This language could not be loaded; your choice applies once it can be. |
| Start view | 89 | The view this device opens on. Not synced. · Learn more |
| Date and time | 97 | How dates and times look and where weeks start, on all your devices. · Learn more |
| Date and time › Week starts on (was "First day of the week", 5 words) | no description | no description |
| Date and time › My day starts at (new) | 55 | unchanged: Work done before this time counts for the previous day. |
| Calendar | 140 (with two key badges) | Working hours and day length for Day and Week, on this device. · Learn more |
| Keyboard | 59 | Every action has a shortcut; press ? to list them. · Learn more |
| Keyboard › Show shortcut hints | 136 | Print the keys in the app itself, not only in tooltips. This device only. |
| Keyboard › Vim keybindings | 121 | Normal, Insert and Command modes with counts, {kbd}, {kbd2} and {kbd3}. This device only. |
| Focus (new) | 99 | The Focus timer: mode, lengths, breaks and sound. Synced to your devices. · Learn more (replaces its last-row "How Focus works" button) |
| Focus › Timer mode | 117 | Pomodoro alternates work and breaks, Flowtime counts up, Countdown runs a set length. |
| Focus › Start work automatically (was "Start the next session automatically", 5 words) | no description | no description |

#### Scenario: Notifications, Capture and About cards
- **WHEN** a user opens `/settings/notifications`, `/settings/capture` and `/settings/about`
- **THEN** each card reads as follows:

| Card | Before | After |
| --- | --- | --- |
| Notifications | 147 | Get reminders while the app is closed. Each device decides for itself. · Learn more |
| Notifications › Include task titles | 215 | Off: the push carries only encrypted ids and this device adds the title. |
| Weekly digest | 149 | An email on your review day with last week's numbers and what is due. · Learn more |
| Weekly digest › Email me the digest (was "Email me a weekly digest", 5 words) | 85 | It names your tasks and projects and goes to your account’s email address. |
| Quick add | 63 | How quick add reads what you type, on this device. · Learn more |
| Quick add › Parse natural language | 142 | Dates and times, {project}, {label}, {p1}–{p4} and {estimate}; "quotes" keep text as is. |
| Voice capture | 63 | Speak a task instead of typing it, on this device. · Learn more |
| Voice capture › Dictate tasks (was "Dictate tasks into quick add", 5 words) | 197 / 112 | A microphone in quick add, or {kbd}; nothing is saved until you press Enter. / This browser has no speech recognition, so voice capture is not available here. |
| Capture | 56 | Save pages and selected text from your browser as tasks. · Learn more |
| Capture › Bookmarklet | 218 | Drag Add to OpenTodo to your bookmarks bar, then click it on any page. |
| Email to task | 175 | Send any email to your personal address and it becomes an Inbox task. · Learn more |
| Email to task › Your address | 152 | Keep it private: anyone who knows it can add tasks. If it leaks, make a new one. |
| About OpenTodo | 80 / 59 | OpenTodo {version} · free and open source · no tracking, no telemetry. (no Learn more) |
| About › Feedback and problems (was "Share feedback or report a problem", 6 words) | 47 | unchanged: Open an issue on GitHub. Every report is read. |
| About › Community (new, from discord-community) | 63 | unchanged: Questions, ideas and other people who use OpenTodo, on Discord. |
| Support OpenTodo | 111 | No paid plan: if it saves you a subscription, a coffee helps. |

#### Scenario: Integrations and Data cards
- **WHEN** a user opens `/settings/integrations` and `/settings/data`
- **THEN** each card reads as follows:

| Card | Before | After |
| --- | --- | --- |
| Calendar apps (CalDAV) | 124 | Sync your tasks with calendar and reminder apps; each project is a list. · Learn more |
| Calendar apps › On this server (was "Calendar apps on this server", 5 words) | 40 / 35 | unchanged: Let calendar apps sync with this server. / Ask the server owner to turn it on. |
| Calendar feeds | 119 | Other calendars in Day and Week, and your tasks in a calendar app. · Learn more |
| Calendar feeds › On this server (was "Calendar feeds on this server", 5 words) | 164 | People can subscribe to calendar addresses and get a private feed of their tasks. |
| Webhooks | 134 | Notify any HTTP endpoint when tasks and projects change. Requests are signed. · Learn more |
| Webhooks › Allow private network targets | 158 | For receivers on your LAN or this machine. Leave off on a public server. |
| API tokens | 67 | For scripts, the ot command and AI assistants. Sent as {header}. · Learn more |
| Assistant | 284 | Plan and change your tasks by talking. Every change is proposed for review. · Learn more |
| Assistant › Small changes without review (was "Apply small changes without review (this device)", 7 words) | 153 | This device: up to 3 existing tasks, done, dates, priority or labels. Undo appears. |
| AI assistants (MCP) | 174 | Let an MCP assistant read your tasks with a token; read-only by default. · Learn more |
| AI assistants › Allow AI assistants (was "Allow AI assistants (MCP endpoint)", 5 words) | 104 / 59 | Every account can connect an assistant with its own token. / The endpoint answers “not found” until turned on. |
| AI assistants › Assistants may make changes (was "AI assistants may make changes", 5 words) | 116 / 76 | People can let an assistant with a dedicated token change their tasks. / Assistants can only read, whatever people choose. |
| AI assistants › Changes to my tasks (was "Allow AI assistants to make changes to my tasks", 9 words) | 430 plus two more sentences | An assistant with a token for changes can edit your tasks; you can undo each one. / No effect yet: the server owner has not allowed assistants to make changes. |
| Your data | 63 | Everything you see is stored on this device and on your server. · Learn more |
| Your data › Export | 115 | Everything you can see as one JSON file, including the Trash. |
| Your data › Import | 92 | An OpenTodo export, a CSV file or another app’s JSON export; open it with {kbd}. |
| Projects | 60 | Deleted items stay in the Trash until restored or purged. · Learn more |
| Projects › Archived projects (new, from sidebar-favourites) | 60 | unchanged: Listed on the All projects page, where each can be restored. |

#### Scenario: People and Server cards
- **WHEN** the owner opens `/settings/people` and `/settings/server`
- **THEN** each card reads as follows:

| Card | Before | After |
| --- | --- | --- |
| Users | 212 | Everyone with an account; you manage every account and choose admins. / Everyone with an account; admins can deactivate, reset and delete members. · Learn more |
| Members | 78 | Invite someone with a single-use link; sign-up stays closed. · Learn more |
| Two-factor policy | 159 | Who must use two-factor authentication. API tokens are never affected. · Learn more |
| Single sign-on | 170 | Sign in with an OpenID Connect provider you run; only that issuer is contacted. · Learn more |
| Project invite links | 157 | Whether project links can also create accounts for new people. · Learn more |
| Project invite links › Invite new people (was "Members can invite new people with project links", 8 words) | 154 | Off: members' links only work for people who already have an account. |
| Backups | 170 | Scheduled copies of the whole server to a folder, S3 or WebDAV, restored here. · Learn more |
| Attachments | 116 | Files on tasks and comments, stored under the data directory and backed up. · Learn more |
| Outgoing email | 117 | Lets this server mail password resets, confirmations and invitations. · Learn more |
| Outgoing email › Mail server | 159 | Not configured: nobody can reset a password or get an invitation by email. |
| Download your data | 205 | The whole server as one archive, to restore into your own OpenTodo server. · Learn more |
| Download your data › Server archive | 100 | Keep it private: it holds every account’s sign-in data. |
| Audit log | 106 | Sign-ins, tokens, invitations, exports and setting changes. Never task content. · Learn more |
| Audit log › Record client addresses (IP) | 135 | Off by default; turning it off erases every stored address. |

#### Scenario: Notices over the limit
- **WHEN** a settings page shows one of the notices that were longer than one line (the demo note, the offline notes of the server-side cards, the shared offline note of Recent activity and the audit log, the weekly digest's email and encryption notes, the calendar feeds encryption note, the CalDAV encryption and plain-http notes, the plain-http webhook warning, the language-load failure, the two push notes, the two outgoing-email transport warnings, the assistant's encryption and kept-provider notes)
- **THEN** it reads as one line of at most 90 characters with the same meaning, and the warnings about unencrypted transport keep saying so on the line

### Requirement: Card icons
A Settings section SHALL NOT draw an icon before its heading on the page. Every section of the You, App and Data groups SHALL still have one icon from the app's icon set, chosen once in the section table (for example: How you work, a compass; Session, a monitor; Password, a key; Two-factor authentication, a shield; Passkeys, a fingerprint; End-to-end encryption, a lock; Recent activity, a history clock), shown in the muted text colour before the section's name in Settings search results and hidden from assistive technology; the name alone names the result.

#### Scenario: Account cards
- **WHEN** the user opens Settings → Account
- **THEN** How you work, Session, Password, Two-factor authentication, Passkeys, End-to-end encryption and Recent activity show their headings without an icon, and a screen reader reads only the titles

#### Scenario: Search shows the same icon
- **WHEN** the user searches Settings for "passkey"
- **THEN** the result for the Passkeys card shows the fingerprint icon from the section table

### Requirement: Learn more links
Every "Learn more" link in Settings SHALL show the pointer cursor, SHALL be underlined like other text links with a stronger underline on hover and focus, and SHALL open its guide section in the Help panel beside Settings. It SHALL be reachable with Tab and activated with Enter.

#### Scenario: Pointer over Learn more
- **WHEN** the mouse rests on any card's "Learn more" link
- **THEN** the cursor is the pointer (hand) and the underline thickens

#### Scenario: Keyboard
- **WHEN** the user tabs to "Learn more" in the Session card and presses Enter
- **THEN** the Session section of the guide opens in the Help panel and Settings stays where it was

### Requirement: Card action labels
A Settings card's action buttons SHALL name the action without a trailing ellipsis, also when the action opens a dialog or a further step ("Set up encryption", "Set up two-factor authentication", "Configure"). Menu items keep the platform convention.

#### Scenario: Encryption
- **WHEN** encryption is off and the user opens Settings → Account
- **THEN** the End-to-end encryption card's button reads "Set up encryption"

### Requirement: Card tiers
Each Settings page SHALL be one flat page: no section SHALL be drawn as a card surface (raised fill, card radius, elevation or border). Every section SHALL be drawn flat: heading, line and rows on the page surface, its rows divided by hairlines, separated from the next section by vertical space. A section heading SHALL outrank its rows: it SHALL be at least the size and weight of a row label and drawn in the strong text colour, never in the muted colour. A page with exactly one section SHALL show no heading for that section, and that section's line SHALL be the page's lead line; no page SHALL show a section heading that repeats the page's title. The anatomy of a section (heading, one line, rows, Learn more) and of a row SHALL be the same on every page, and the settings anatomy test SHALL check it.

#### Scenario: Account page tiers
- **WHEN** a user opens `/settings/account` on a 1200 px wide screen in light and in dark
- **THEN** the session, profile, password, passkeys and linked accounts sections are all flat on the page surface with hairlines between their rows, and every row keeps its label, line, state and control as before

#### Scenario: Phone tiers
- **WHEN** the same page is opened on a 390 px wide screen
- **THEN** the sections stack in the same order, controls other than switches sit under their labels, and the page has no horizontal scroll

#### Scenario: Anatomy unchanged
- **WHEN** the settings anatomy test runs over every panel
- **THEN** each section has one heading, one line of at most 90 characters, rows with label and control, and at most one Learn more link

#### Scenario: Only one primary card
- **WHEN** a change draws a section on the Server page with the card surface
- **THEN** the settings anatomy test fails naming the page and the section

#### Scenario: One-section page
- **WHEN** a user opens `/settings/server/backups`, whose page has the backups section and the restore section, and then `/settings/capture/voice`, whose page has one section
- **THEN** Backups shows both section headings above their rows in the strong colour, and Voice capture shows its title, its lead line and its row with no section heading

#### Scenario: Duplicate title fails the test
- **WHEN** a page shows a section heading equal to its own title
- **THEN** the settings anatomy test fails naming the page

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

### Requirement: Settings page length
No Settings page (a one-page section, an overview or a sub-page) SHALL be taller than about 1.5 screens at 1280×800 or at 390×844 for the owner of a server with every owner feature on, except pages whose length is a growing list of records (the audit log, recent activity) and single-feature set-up pages (the assistant and AI assistants for the owner). `scripts/ux-audit/settings-heights.mjs` SHALL measure every page at both sizes.

#### Scenario: Measuring
- **WHEN** a developer runs `node scripts/ux-audit/settings-heights.mjs` against a built server
- **THEN** it prints the height of every section, overview and sub-page it reaches by following the list and the overview rows, in pixels and in screens, at 1280×800 and 390×844, and marks those taller than 1.5 screens

### Requirement: Settings save behaviour
Every Settings control SHALL follow one save rule. A single control (a switch, a select, a segmented control, a radio group) SHALL save when its value changes, with no Save button, and SHALL show the saved value in place. A form of several fields that belong together (for example the outgoing email server, single sign-on, attachment limits, the focus timer's lengths, a workspace's name and colour) SHALL show a save bar while it has unsaved changes, holding Save and Discard; the bar SHALL NOT be shown when nothing has changed. The bar stays in view at the bottom of the page while the form runs on below the window. When the bar appears or grows over the field that has focus, the page SHALL scroll that field clear of it through the app's focus-not-obscured handling, without moving focus; focus that lies outside the bar's column or in a menu, sheet or dialog drawn over it SHALL not move the page. Leaving a page or closing a form with unsaved changes SHALL ask whether to discard them. A save that fails SHALL put back the last saved value, keep a form's draft, and say what went wrong next to the control or in the save bar. Settings are server or device state, not ops: a save that needs the server SHALL be disabled offline with the panel's offline note, and a device setting SHALL save offline.

#### Scenario: A switch saves at once
- **WHEN** the owner turns on Allow attachments on `/settings/server/attachments`
- **THEN** the setting is saved without pressing a button, and the switch shows On after the server confirms

#### Scenario: Save bar on a form
- **WHEN** the owner changes the maximum file size on the same page
- **THEN** a save bar with Save and Discard appears, Discard restores the saved size and hides the bar, and Save stores the size and hides the bar

#### Scenario: The bar does not cover the field being typed in
- **WHEN** an owner in a short window clicks the workspace's Name field near the bottom of the page and types one character
- **THEN** the save bar appears, the page scrolls so the Name field sits just above it, and the typing goes on in the field

#### Scenario: Leaving with unsaved changes
- **WHEN** the owner has edited the outgoing email host without saving and opens another settings page
- **THEN** a dialog asks whether to discard the change, and Cancel keeps the page and the draft

#### Scenario: Failed save
- **WHEN** a switch's save is refused by the server
- **THEN** the switch returns to its previous position and a message next to it says why

#### Scenario: Offline
- **WHEN** a user opens Attachments offline
- **THEN** the switch and the fields are disabled with the offline note, while a device setting such as the calendar grid hours still saves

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

### Requirement: AI section in the Data group
Settings SHALL have an **AI** section in the Together and connected group, before Integrations, with an overview and four pages (ai-settings "AI pages"): `ai/assistant` (who answers, whether you accept it, and this device's switches), `ai/apps` (AI apps: the endpoint and its connect dialog), `ai/agents` (agent accounts) and `ai/routines` (routines with AI steps and memory). Integrations SHALL keep Calendars, Issues, Webhooks and Links to other apps, and hold API tokens.

#### Scenario: Finding the assistant settings
- **WHEN** a user opens Settings and looks in the Together and connected group
- **THEN** an AI section lists Assistant, AI apps, Agent accounts, and Routines and memory, and Integrations no longer lists the assistant or the MCP endpoint

#### Scenario: Agent accounts open in a side drawer
- **WHEN** a user opens an agent account on `ai/agents`
- **THEN** its API tokens and agent-to-agent setup open in a side drawer instead of expanding inside the list

### Requirement: Legacy AI addresses redirect in place
Previous Settings addresses for the moved pages SHALL redirect in place without adding a history entry: `integrations/assistant` SHALL open `ai/assistant` and `integrations/mcp` SHALL open `ai/apps`. The `ai` anchor on the assistant page SHALL keep working.

#### Scenario: Old MCP address opens AI apps
- **WHEN** a user opens `/settings/integrations/mcp`
- **THEN** the app opens `/settings/ai/apps` and replaces the URL in place

#### Scenario: Old assistant address opens the assistant
- **WHEN** a user opens `/settings/integrations/assistant`
- **THEN** the app opens `/settings/ai/assistant` and replaces the URL in place

### Requirement: AI pages follow the search and help
Settings search, the command palette, the assistant's set-up link and the in-app help SHALL name the AI pages by their new paths, so every AI setting is found under its AI page.

#### Scenario: Searching for a memory setting
- **WHEN** a user searches Settings for "memory"
- **THEN** the result opens the Routines and memory card on `ai/routines`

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
