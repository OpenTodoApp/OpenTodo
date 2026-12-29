## Why

Reports from the 25 December triage, after 1.29.0. French "dans deux semaines" is not read as a date while "dans 2 semaines" is (#3625). A task in Someday has no Clear in its date sheet or in the Do on popover (#3606). On Android, the Add task launcher shortcut opens the web app's sheet without the keyboard while the + opens the native one (#3596), and the native sheet on a reusable list offers none of its ticked items (#3602). The nightly performance run found a cursor move in a 2,000-task list at 198 ms against a budget of 50 ms since tasks open in the side panel by default (#3629). Two guides name Shift+S for Skip, which is Shift+K.

## What Changes

- Quick add reads counts two to twelve written as words where it reads a number: "in two weeks", "dans deux semaines", "alle zwei Wochen", in the languages that have them; both ports share the words and the vectors.
- Clear in the phone date sheet and in Do on takes a task out of Someday, with no date; picking Someday again in the sheet does the same.
- Android: Add task from the launcher shortcut or the quick settings tile opens the native sheet where native screens are on, also from a cold start; elsewhere the web app's as before.
- On a reusable list the native frame is told the add button is not a plain task add, so the web app's sheet with the ticked items opens (iOS and Android).
- The side panel follows a cursor move once the move has been painted, and skips the tasks a fast cursor passed.
- Guides: Skip is Shift+K.

## Impact

- Web: `lib/nlp` (dates `countAt`, vocabularies), `phone/screens/TaskDateSheet.tsx`, `app/task-detail/WhenEditor.tsx`, `app/Shell.tsx`, `app/sidePanel.tsx`.
- Server: `internal/quickadd` (`countAt`, `vocab.json`).
- Android: `MainActivity.kt`, `frame/Frame.kt`.
- Docs: `docs/repeat-rules.md`, `docs/recurring-and-reminders.md`.
- No op, route, setting or dependency.
