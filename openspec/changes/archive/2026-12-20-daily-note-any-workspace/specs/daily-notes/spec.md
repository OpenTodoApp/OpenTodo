## MODIFIED Requirements

### Requirement: Opening a daily note
While Daily notes is on, `g j`, "Open today's note" in the command palette, a Today's note row under All notes in the Notes sidebar and an icon button in Today's header SHALL open the note of today, where today is the user's date after the day start. A day without a note SHALL open as a draft showing the filled template; the note SHALL be written only at the first change the user makes (typing, pasting, ticking, formatting), and a draft left unchanged SHALL write nothing. In a daily note, ‹ and › in its header, and `[` and `]` while no text field has focus, SHALL open the previous and next day. The note of a day SHALL be the same in every workspace: it SHALL open, and take typing, from whichever workspace is current, wherever it was written. It SHALL all work offline.

#### Scenario: Browse without writing
- **WHEN** the user presses `g j`, then `[` three times, then closes the note without typing
- **THEN** no note was created, and nothing is sent on the next sync

#### Scenario: Day start
- **WHEN** a user whose day starts at 04:00 presses `g j` at 01:30 on 2026-11-13
- **THEN** the note of 2026-11-12 opens

#### Scenario: First keystroke
- **WHEN** the user opens today's draft offline and types "Slept badly"
- **THEN** today's note is created with the template's text and the line, it is listed on the Notes page, and it reaches the other devices on the next sync

#### Scenario: Setting off
- **WHEN** Daily notes is off
- **THEN** `g j` does nothing, the palette offers no "Open today's note", and neither the Notes sidebar nor Today shows the entry

#### Scenario: Another workspace
- **WHEN** today's note was written in the workspace Home and the user switches to Work and presses `g j`
- **THEN** today's note opens with its text and takes typing, rather than a draft that drops the keys
