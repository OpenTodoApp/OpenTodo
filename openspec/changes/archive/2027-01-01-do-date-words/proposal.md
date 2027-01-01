## Why

The When editor calls the day a task is planned for **Do on**, but reminders, settings, display options, filters, Process the Inbox and the guides still call it "due", which reads as a deadline. A user found the reminder menu's "Before the due time" beside "Before the deadline" contradictory (#4262).

## What Changes

- Every text a person reads that names the planned day says **do date**, **do time** or **Do** instead of "due": the reminder menu (**Before the do time**, **At the do time**), the When editor's fields, Display options (**Do date** in Group by and Order by), the filter builder, Process the Inbox ("Do on Fri 23 Oct"), the activity ("moved the do date to …"), statistics and shortcuts' descriptions. English, Italian, German, French and Spanish are reworded; other catalogs keep their words until their translators change them.
- The guides follow, and Dates and times says in one line what the do date and the deadline are.
- Nothing else changes: the stored field and the API keep `due`, filter keywords (`due`, `overdue`) and quick add's words (`due friday`, `remind me at due time`) still work.

## Capabilities

### Modified Capabilities
- `date-time-preferences`: the name of the planned day in the interface.

## Impact

Web strings and docs only. No op schema, route or setting change.
