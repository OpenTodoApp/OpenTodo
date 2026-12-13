## ADDED Requirements

### Requirement: Move several projects to the Trash
While projects are ticked on the Projects page's Active tab or its Archived tab, and every ticked project is the user's own and not shared, the selection bar SHALL offer **Move to Trash**. It SHALL ask first, naming how many projects were ticked and how many open tasks go with them, and SHALL then move the ticked projects and their sub-projects, archived or not, to the Trash in one batch with one Undo toast. A shared sub-project SHALL stay, with everything under it, and SHALL move up to its nearest ancestor that stays; every project that goes keeps its tasks, as deleting one project does, and stays in the Trash for 30 days. While a shared project is ticked, the bar SHALL NOT offer Move to Trash. The batch SHALL apply locally at once, work offline and converge per field.

#### Scenario: Clear the archive after an import
- **WHEN** the user opens the Archived tab, chooses **Select all** in the page's menu and **Move to Trash** in the bar, and confirms "Move 200 projects to the Trash?"
- **THEN** the archived projects and their sub-projects are in the Trash, the Archived tab is empty, and the toast's Undo brings them all back

#### Scenario: A shared project in the selection
- **WHEN** the user ticks "Home" and a shared project "Team"
- **THEN** the bar offers Archive but not Move to Trash

### Requirement: Select several archived projects
The Archived tab SHALL tick projects as the Active tab does (Ctrl or ⌘+click, Shift+click, Space or x, Ctrl+A, Escape, and **Select projects** in the page's menu), only projects the user may restore being tickable. Its selection bar SHALL show the count, **Restore**, Move to Trash (see "Move several projects to the Trash") and Clear. Restore SHALL bring every ticked project back in one batch with one Undo toast, each one alone as restoring one does, and each SHALL join this device's list that automatic archiving skips. On both tabs, **Select all** in the page's menu SHALL show the boxes and tick every listed project the user may tick. Each tab keeps its own selection, cleared when the tab changes; the selection is device state, never synced.

#### Scenario: Restore three at once
- **WHEN** the user Ctrl+clicks three archived projects and chooses Restore in the bar
- **THEN** the three are back in the sidebar in one batch, and Undo archives them again
