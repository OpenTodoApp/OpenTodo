## ADDED Requirements

### Requirement: Native lists keep the web lists' menus
With Native screens on, in the Android and iPhone apps, every native list's header menu SHALL end with More options, which opens over the native screen the menu the same list shows with Native screens off: a project's, a label's or the Inbox's own menu, or Today's or Upcoming's, with every item it holds. Today's menu SHALL offer Display options. Where the person can edit the project, its menu SHALL offer Add a section, and each section heading SHALL have a menu button that opens the web section's menu. While the person types in a field these menus open in the web list (a Rename, a new section's name, a project's note), the native screen SHALL step aside, as it does under a sheet. Every write SHALL be the web menu's own operation, offline included.

#### Scenario: Archive a project from the native list
- **WHEN** the person opens a native project's menu, chooses More options, then Archive
- **THEN** the project's web menu showed over the list, the project is archived, and the laptop shows it archived after the next sync

#### Scenario: Today's briefing
- **WHEN** the person chooses More options in the native Today's menu
- **THEN** the web Today's menu shows, with Hide briefing, Show on a display and the other items it offers with Native screens off

#### Scenario: Rename a section
- **WHEN** the person taps the menu button of the section "Later" in a native project and chooses Rename
- **THEN** the web list shows with the section's name field focused, and after Enter the native list names the section with the new name

#### Scenario: Add a section
- **WHEN** the person chooses Add a section in a native project's menu and types "Errands", then Enter
- **THEN** the project has a section "Errands", in the native list and on the laptop after sync

#### Scenario: A viewer
- **WHEN** the person only views a shared project
- **THEN** its native menu offers More options but not Add a section, and its section headings have no menu button
