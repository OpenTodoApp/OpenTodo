## ADDED Requirements

### Requirement: All projects start view
The built-in start view choices SHALL include "All projects", which opens the device on the Projects page (its Active tab) that lists every project. Like every start view it SHALL be a per-device preference in local device state, never synced and never written as an operation, so it works offline and has nothing to converge, and it SHALL apply only when the app opens at its root or from the sidebar's Tasks space; a deep link, a notification tap and a reload of another page SHALL keep their page. The Projects page always exists, so this choice SHALL never fall back. Opened as the start view at launch, the page SHALL leave focus where the browser put it, so a shortcut typed at once works; opened any other way it SHALL focus its find field where a keyboard is likely. A stored start view value the app does not know SHALL open the Inbox without a notice, so an older version reading "All projects" opens the Inbox; from this version on, Settings SHALL show such a value as the Inbox.

#### Scenario: Open on all projects
- **WHEN** the user chooses "All projects" as the start view on their phone and opens the app again
- **THEN** the Projects page opens with the active projects, while the laptop still opens on its own start view

#### Scenario: A deep link wins
- **WHEN** the start view is All projects and the app opens from a notification for a task
- **THEN** that task opens, not the Projects page

#### Scenario: Shortcuts work right after launch
- **WHEN** the start view is All projects and the app opens on a desktop
- **THEN** the find field is not focused, so a single-key shortcut typed at once runs; opening Projects later from the sidebar focuses the find field

#### Scenario: An unknown start view falls back
- **WHEN** the device's stored start view is a value this version does not know
- **THEN** the app opens on the Inbox with no notice, and Settings shows the Inbox as the start view
