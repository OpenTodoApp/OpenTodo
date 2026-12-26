## Why

A Project widget showing a saved view lists tasks from several projects as one long list, with nothing saying which project each comes from (#3586).

## What Changes

- The web app publishes each saved-view row's project name (none for a task without a project); a project's own rows stay as they are.
- The Android Project widget shows that name on the row's detail line and reads it aloud, as the Today widget does.
- The bridge contract gains an optional `project` on a Project widget row; older shells ignore it.

## Impact

- Web: `lib/shellPublish.ts` (`shellViews`); generated contract files.
- Android: `WidgetModel.kt` reads the field; the row layout already has the project line.
- iOS: the contract only. Its widgets show no project names on any row yet, the Today widget included.
- No op, route, setting or dependency.
