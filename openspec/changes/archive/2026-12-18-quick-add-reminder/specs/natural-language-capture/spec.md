## ADDED Requirements

### Requirement: A reminder from quick add's tools
Every quick add with a tool row (the phone's sheet, a list's quick add line and the native sheets) SHALL offer a reminder by touch: a Reminder tool after the date tool that opens one row of presets (at the due time, 15 minutes, one hour and one day before, and tomorrow at 09:00) and Custom…, which writes the reminder word at the end of the line. A reminder picked there SHALL be written into the line as reminder words the parser reads back ("remind me 1 hour before"), so the reminder chip and the saved reminder come from parsing exactly as typed words do. A pick SHALL keep the reminders already on the line, and SHALL offer a reminder relative to the due only while the line has a due.

#### Scenario: Pick a reminder
- **WHEN** the line reads `Call the plumber tomorrow 17:00` and the user picks one hour before
- **THEN** the line reads `Call the plumber tomorrow 17:00 remind me 1 hour before`, a reminder chip reads `1 hour before`, the field keeps focus, and sending adds the task with a reminder at 16:00 tomorrow

#### Scenario: Words in the line's language
- **WHEN** the line's language is German, the line has a due and the user picks one hour before
- **THEN** the line ends with `erinnere mich 1 Stunde vorher`, and in every bundled language the words written parse back as the picked reminder

#### Scenario: A native shell that does not know the tool
- **WHEN** the native sheet of a shell generated from contract version 1 asks for a line's preview
- **THEN** the preview has no Reminder tool, and its other tools are as before

#### Scenario: No offset without a due
- **WHEN** the line reads `Call the plumber` and the user opens the reminder choices
- **THEN** only Tomorrow 09:00 and Custom… are offered
