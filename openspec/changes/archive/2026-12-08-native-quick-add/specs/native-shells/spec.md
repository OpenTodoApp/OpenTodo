## ADDED Requirements

### Requirement: Quick add over the bridge
Over bridge version 2 the web app SHALL provide a `quick-add` view, asked as a one-shot query with the line (text, caret, the list's route, dismissed spans). It SHALL answer from the web sheet's own parse with:
- the recognised spans;
- the chips with their words;
- the unmatched tokens;
- the dashed date chips;
- the tools' options, each with what it puts in the line: a token, or the line with its new date words;
- whether parsing is on.

A `quick-add` intent SHALL add the line, or several pasted lines, as the web sheet adds them: the same parse, the same list defaults, created through the app's operations, answered with Undo. The `chrome` event SHALL say whether the add button adds a task. A locked account SHALL answer the view as locked.

#### Scenario: Same chips
- **WHEN** the native sheet asks the view for "Call Sam tomorrow 9 p1 #Home"
- **THEN** the answer's chips and spans are those the web sheet shows for the same line at the same moment

#### Scenario: Same task, offline
- **WHEN** the phone is offline and the person sends "Call Sam tomorrow 9 p1 #Home" from the native sheet over the Inbox
- **THEN** the task is created locally with that title, date, time, priority and project, Undo is offered, and the laptop shows it after the next sync

#### Scenario: A dismissed chip
- **WHEN** the person dismisses the date chip of "Read Friday's notes" and sends
- **THEN** the task's title is "Read Friday's notes" and it has no date
