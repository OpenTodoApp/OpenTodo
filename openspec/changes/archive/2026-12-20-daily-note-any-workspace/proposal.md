# The daily note opens from every workspace

## Why

GitHub issue #3190: there is one daily note per day for the account (its id is derived from the user and the day, as the daily-notes design chose), but the note page read it only from the current workspace. From another workspace it showed the draft, and the keys typed were lost or written into a note the page could not show.

## What Changes

- The daily note page reads the day's note by its id in every workspace, so it opens and takes typing wherever it was written.
- Nothing else changes: where a new daily note is written (the setting's project, else the current workspace) stays as it was.

No new op field, no route, no environment variable.

ROADMAP.md: none (a bug fix from an issue).

## Capabilities

### Modified Capabilities

- `daily-notes`: Opening a daily note.
