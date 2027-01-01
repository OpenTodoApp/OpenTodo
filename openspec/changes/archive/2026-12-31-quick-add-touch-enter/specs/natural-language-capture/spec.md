## MODIFIED Requirements

### Requirement: A wrapping line and notes in quick add
Quick add's field SHALL wrap a long title onto further lines and grow with it up to five lines, then scroll vertically; it SHALL never scroll sideways. The title SHALL stay one line of text: Enter SHALL add the task, and a line break pasted into a field that holds text, or dictated, SHALL become a space (a multi-line paste into an empty field stays the paste offer). The controls beside the field SHALL stay beside its first line, and the inline tints SHALL wrap with the text.

Shift+Enter in the field SHALL open a notes field under it and move the caret there, except in the command bar's Add mode, where Shift+Enter keeps adding and opening the task, and on a screen that has its own notes field for the new task (the share screen). On a touch screen where no hardware keyboard has been seen, Shift is the on-screen keyboard's own capital (iOS turns it on after a full stop), never a chord: there Enter SHALL add the task whether or not Shift is reported, in the field and in the command bar's Add mode alike, and the notes field opens with its button. The text of the notes field SHALL be saved as the new task's notes, trimmed and never parsed, in the same local operation that creates the task, so it works offline and converges like any task field. In the notes field Enter SHALL add the task, Shift+Enter SHALL insert a line break, and Backspace in the empty field SHALL close it and put the caret at the end of the title. The notes field SHALL grow up to six lines, then scroll. After an add both fields SHALL be empty and the notes field closed.

#### Scenario: A long title wraps
- **WHEN** the user types a title longer than the field's width
- **THEN** the field shows it on two or more lines with no sideways scroll, and Enter adds the task with the whole title

#### Scenario: Notes while adding
- **WHEN** the user types `Read the article tomorrow`, presses Shift+Enter, types `https://example.com/article` and presses Enter
- **THEN** a task "Read the article" due tomorrow is added with the notes `https://example.com/article`, and quick add is empty with its notes field closed

#### Scenario: Notes are never parsed
- **WHEN** the notes field holds `tomorrow #work p1` and the line holds `Pay rent`
- **THEN** the task "Pay rent" is added with no date, project or priority from the notes, and its notes read `tomorrow #work p1`

#### Scenario: Closing empty notes
- **WHEN** the notes field is open and empty and the user presses Backspace
- **THEN** the notes field closes and the caret is at the end of the title

#### Scenario: The command bar keeps add and open
- **WHEN** the user presses Shift+Enter in the command bar's Add mode
- **THEN** the task is added and opened, and no notes field opens

#### Scenario: The on-screen keyboard's capital does not open the notes
- **GIVEN** a phone with no hardware keyboard, its on-screen keyboard showing a capital after a dictated full stop
- **WHEN** the user presses Enter in quick add's field and the press says Shift
- **THEN** the task is added and no notes field opens
