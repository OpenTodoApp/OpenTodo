# Proposal

## Why

The server keeps every change of a note in its history, but a standalone note shows none of it: putting back last week's text needs the API. Poznote and most note apps show versions with what changed and a way back. This is the fourth of six note features pixari chose on 2026-12-18.

## What Changes

- A **Versions** button beside an open note's menu opens its versions: the times the text changed, newest first, each with who and from which device; edits by one person on one device within five minutes are one version.
- The chosen version shows its changes against the note as it is now, line by line (removed and added lines marked, also for screen readers).
- **Restore this version** writes that text back as a new edit: it syncs like any edit, becomes a version itself, and Undo takes it back.
- Versions are read from the server, so they need a connection; offline the dialog says so. Older versions follow the existing compaction (one per day after 30 days).
- There is no separate "Save version": every edit is kept.

## Capabilities

### Modified Capabilities

- `standalone-notes`: new requirement "Versions of a note".

## Impact

- `web/src/app/notes/NoteVersionsDialog.tsx` (lazy), `web/src/lib/lineDiff.ts`, `NoteEditor.tsx`, `lib/history.ts` and `lib/api.ts` (the note history route already exists), locales, tests, `docs/`.
- No server, op or data change.
