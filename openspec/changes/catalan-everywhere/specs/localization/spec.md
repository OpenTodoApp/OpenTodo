## RENAMED Requirements
- FROM: `### Requirement: Catalan as a community language`
- TO: `### Requirement: Catalan as a maintained language`

## MODIFIED Requirements

### Requirement: Catalan as a maintained language
Catalan (`ca`, shown as Català) SHALL be shipped as a maintained language, complete on every surface: the web app, the service worker's notifications, the emails and the weekly digest, notification-channel messages, the browser extension, the Android and iOS shells and the Obsidian plugin. Its catalogs MAY start as a machine draft, SHALL have been reviewed by a person who reads Catalan, and SHALL name that reviewer in the translation guide. The tags `ca`, `ca-ES` and any other `ca` tag SHALL resolve to `ca`. The preference SHALL be written, synced and converged like any other language preference, and SHALL work offline once the catalog is cached.

#### Scenario: Catalan browser
- **WHEN** a user whose browser prefers `ca-ES` opens the app without ever choosing a language
- **THEN** the interface is Catalan, the root element's `lang` is `ca`, and dates and numbers use the `ca-ES` locale

#### Scenario: Catalan listed
- **WHEN** the user opens the Language panel
- **THEN** `Català` is listed with the maintained languages, after Polski, and picking it shows no community caption

#### Scenario: Catalan interface
- **WHEN** the user picks Català and opens Today with an overdue task
- **THEN** the headings, the row's due label, the quick-add placeholder and the row menu are in Catalan, and the task's title is as written

#### Scenario: Older client receives Catalan
- **WHEN** a device running a release without Catalan receives `language: "ca"` from another device
- **THEN** it behaves as `system` and keeps the stored value, and the newer device stays in Catalan

#### Scenario: Email in Catalan
- **WHEN** a person whose app is in Catalan is sent the weekly digest
- **THEN** the digest is in Catalan, with its dates as «dt. 20 d’oct.» and its late tasks under «Encara obertes d’abans»

#### Scenario: Password reset from a Catalan browser
- **WHEN** someone asks for a password reset from a browser whose first language is `ca`
- **THEN** the email is in Catalan and its expiry reads in hours or days («1 hora», «24 hores»)
