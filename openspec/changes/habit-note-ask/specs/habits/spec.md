## MODIFIED Requirements

### Requirement: Check-in notes
While Habits is on, checking in a habit that asks how it went (its option **Ask how it went after each check-in**, off by default and so off for every habit made before it) from the Habits screen, the Today strip or its page SHALL open a single "How did it go?" line in place, and checking in any other habit SHALL write the check-in and open nothing; the line SHALL open without moving focus from the list for keyboard users until they press Tab; typing and pressing Enter SHALL save the text as the note of that day's occurrence record, and Escape, leaving it, or its **Not now** button (one tap or click, also beside a touch screen's **Add a note**) SHALL write nothing. The option SHALL be the habit's own setting, synced and converging as its other settings do, offline included. A past day in the thread or the month grid SHALL offer **Note** to add or change that day's note; for a day without a record it SHALL first ask for its state. A check-in note SHALL be ordinary task note content: formatted, able to hold `[[` links, found by note search with the habit's title and the date, encrypted on an end-to-end encrypted account, editable offline and converging as task notes do. Logging a check-in through the API, CLI or MCP SHALL write no note unless one is given.

#### Scenario: A line after the run
- **WHEN** the user checks in Run, which asks how it went, and types "5k, knee a bit sore" and presses Enter
- **THEN** today's record of Run holds that note, the day shows a note mark, and one Undo removes the note and keeps the check-in

#### Scenario: Nothing to say
- **WHEN** the user checks in Read and presses Escape on the line
- **THEN** only the check-in is written

#### Scenario: A note for yesterday
- **WHEN** the user chooses Note on yesterday's done day of Run and writes "Easy pace"
- **THEN** yesterday's record holds the note and the streak is unchanged

#### Scenario: Two devices
- **WHEN** two offline devices each add a note to the same day's record and both sync
- **THEN** every device shows the same note, merged as concurrent edits of one task note merge

#### Scenario: A habit that does not ask
- **WHEN** the user checks in Stretch, whose option is off
- **THEN** the check-in is written and no line opens

#### Scenario: Not now
- **WHEN** the user checks in Read, which asks how it went, and taps **Not now**
- **THEN** the line closes and only the check-in is written
