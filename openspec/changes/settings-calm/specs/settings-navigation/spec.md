# Spec Delta

## ADDED Requirements

### Requirement: Desktop sections open directly without duplicate overviews
From 1024 px wide, opening a Settings section that has sub-pages SHALL navigate directly to its first visible sub-page instead of rendering a separate overview list that repeats the navigation pane. Below 1024 px, the drill-down section list and section overview SHALL remain unchanged.

#### Scenario: Opening a section with sub-pages on desktop
- **WHEN** a user at 1280 px clicks "Appearance" in the Settings navigation pane
- **THEN** the first visible sub-page of Appearance opens in the main pane and its row is marked current in the navigation pane

#### Scenario: Opening a section with sub-pages on a phone
- **WHEN** a user at 390 px taps "Appearance" in the Settings list
- **THEN** the Appearance overview lists its sub-pages with a Back action to Settings

### Requirement: Consolidated Settings pages with legacy redirects
Fragmented 1–3 row sub-pages SHALL be consolidated (`appearance/layout`, single-page `language`, `integrations/calendars`, and `server/defaults`), and every previous `/settings/<section>/<page>` URL SHALL redirect in place without adding a history entry. Client-side preferences SHALL remain offline-editable and converge via the existing operation log.

#### Scenario: Legacy sub-page bookmark redirects cleanly
- **WHEN** a user opens `/settings/integrations/caldav` or `/settings/appearance/task-details`
- **THEN** the app opens the consolidated page that holds those settings and replaces the URL in place

#### Scenario: Consolidated pages work offline
- **WHEN** the device is offline and the user opens a consolidated Settings page
- **THEN** client-side preferences remain editable offline and converge via the existing operation log, while server-only rows show their offline state

### Requirement: Progressive disclosure and 1.5-screen page height ceiling
Every Settings page SHALL stay within 1.5 screens at 1280×800 and 390×844 using progressive disclosure: `About` renders external links as a compact link strip, `Capture › Quick add` hides per-language checkboxes while following browser languages, `Server › Audit` places retention/export in a disclosure, and `Server › Backups` opens configuration in a dialog.

#### Scenario: Quick add hides language grid when following browser
- **WHEN** "Follow browser languages" is enabled in Capture › Quick add
- **THEN** the individual language checkboxes are hidden until the user turns "Follow browser languages" off

#### Scenario: Backups opens configuration in a dialog
- **WHEN** an owner clicks "Configure" on Server › Backups
- **THEN** backup destination, schedule, retention, and passphrase fields open in a modal dialog that traps focus and returns focus on close

### Requirement: Unified People view for users and invitations
Settings › People › Users and invitations SHALL present Users and Invitations in one unified view with a segmented switch ("Users" and "Invitations" with pending count) and one primary "Invite someone" action at the top. Each user row SHALL keep all administrative actions in one overflow menu with destructive actions separated at the bottom.

#### Scenario: Switching between Users and Invitations
- **WHEN** an administrator switches from "Users" to "Invitations" on the People page
- **THEN** pending and past invitations appear in place without scrolling past the user list

### Requirement: Calmer row rhythm and non-truncating controls
Settings sections SHALL NOT nest ad-hoc bordered boxes inside flat sections. Select controls inside a `SettingRow` SHALL have sufficient width to display their selected option without unnecessary truncation on desktop.

#### Scenario: Select label fits without truncation on desktop
- **WHEN** a user views the "Click a task to" select at 1280 px
- **THEN** the selected option label is readable without premature ellipsis truncation
