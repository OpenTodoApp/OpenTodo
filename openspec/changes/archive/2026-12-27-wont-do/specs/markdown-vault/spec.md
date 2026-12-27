## ADDED Requirements

### Requirement: Won't do in files
A line `- [-]` (the Obsidian Tasks "cancelled" checkbox) SHALL be a task line in the Obsidian format, in project files and in a whole vault. It SHALL read as a task closed as won't do (`completed_at` set and `skipped` true), closed at 12:00 local on its `❌` date when present and at the sync time otherwise; `❌ <date>` SHALL be a field of the line, no longer kept as text. A won't-do task SHALL be written `- [-] … ❌ <date>`. Changing a line between `[ ]`, `[x]` and `[-]` SHALL reopen, complete or close the task as won't do. On a recurring line, `[-]` SHALL skip the current occurrence: the series moves to its next occurrence and the skipped occurrence is recorded as skipped, not done. The SilverBullet format SHALL keep writing `[x]` for a won't-do task and SHALL not change its mark. The Go engine and the Obsidian plugin's engine SHALL read and write these lines identically, pinned by the shared line vectors. Like every vault change, the result syncs as ordinary operations and converges by last-writer-wins; a device offline meanwhile receives it on its next sync.

#### Scenario: Cancel a line in Obsidian
- **WHEN** the user changes `- [ ] Call Anna 🆔 <id>` to `- [-] Call Anna ❌ 2026-12-27 🆔 <id>` and syncs
- **THEN** the task is closed as won't do at 12:00 local on 2026-12-27, and the app shows it faint among completed tasks

#### Scenario: Won't do in the app
- **WHEN** the user marks a task Won't do in the app on 2026-12-27 and the vault syncs
- **THEN** its line reads `- [-] … ❌ 2026-12-27 🆔 <id>`

#### Scenario: Cancel a recurring line
- **WHEN** a line with `🔁 every week` and `📅 2026-12-28` is changed to `- [-]` and synced
- **THEN** the line reads `- [ ]` with `📅 2027-01-04`, and no done occurrence is added

#### Scenario: Existing cancelled lines
- **WHEN** a project file already holds `- [-] Old idea ❌ 2026-03-01` from before this change and syncs
- **THEN** a task "Old idea" is created closed as won't do, and no open task appears

#### Scenario: SilverBullet
- **WHEN** a won't-do task is written in the SilverBullet format
- **THEN** its line reads `* [x]` and a later sync leaves the task won't do
