# Show a habit's total kept days and name the note list

## Why

GitHub issue #3441: a person who imported a habit with a thousand entries could not see how many days they had kept it. OpenTodo already counts that for a graduated habit ("Kept for 94 days"), but an open habit's page never showed it. On the same page, the list called "Check-ins" holds only the records with a note, which reads as every check-in.

## What Changes

- A habit's page SHALL show its total kept days as a **Total** tile: done, tiny and partial days over its lineage, never skipped or open records. The count is the one the Graduated group already shows as "Kept for 94 days", derived on the device from its rows, offline too.
- The habit page's note list is named **Check-ins with a note**, and its count reads "N check-in with a note" / "N check-ins with a note", so it is clear it lists only records that hold a note.

No new op field, route, setting or environment variable. No server or sync change: the habits route already carries `kept_days`.

## Out of scope

- Changing which records count as kept, or imported skipped days.
- Showing the total outside the habit's page.

ROADMAP.md: none (an enhancement from an issue).

## Capabilities

### Modified Capabilities

- `habits`: the habit page's numbers include its total kept days, and the note list is called Check-ins with a note.
