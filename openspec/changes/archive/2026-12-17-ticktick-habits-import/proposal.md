# Proposal

## Why

TickTick exports habits apart from tasks, as an Excel workbook with one sheet per habit and its whole log (GitHub issue #2699). People who tracked habits in TickTick for years lose that history when they switch: the CSV backup we import has no habits.

This change advances the "Switch from another app" migration work. It adds no ROADMAP.md item.

## What Changes

- A new import format, `ticktick-habits`, read from TickTick's habit export (`.xlsx`). Any Excel workbook is offered to it; a workbook without habit sheets is refused.
- Each sheet becomes a habit with the same name; its frequency becomes the schedule or a weekly or monthly target, an amount goal ("8 Glass/day") becomes an amount habit, an archived habit arrives graduated.
- The log becomes the habit's history as the app records it: done days, skipped days ("not achieved"), the day's amount for amount habits, and mood and log text as the day's note.
- Reminders and TickTick's sections are not imported; the preview says so for reminders.
- The workbook is read with the Go standard library (`archive/zip`, `encoding/xml`), under the ZIP limits and with bounds on rows, columns and cell length. No dependency.
- Settings → Import offers "TickTick habits (.xlsx)" next to the TickTick backup, and accepts `.xlsx` files.

## Out of Scope

- Other spreadsheets: a workbook is read only as TickTick's habit export.
- TickTick's habit reminders and sections, and the export's localized headings (the English export is the one known).
- Any op schema change: every field written already exists.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `data-import`: a format that brings habits with their check-in history.

## Impact

- Server: `internal/importer` (an `.xlsx` reader, the profile, habit planning); undo also removes habit tallies.
- Web: the format label and the file picker's accepted types; one new message in every catalog.
- CLI: `ot import --format ticktick-habits`.
- Docs: `docs/import.md`, `docs/switch/ticktick.md`.
