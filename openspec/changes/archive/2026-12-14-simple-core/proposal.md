## Why

The community survey's most frequent frustration (#2746) is that OpenTodo feels complex for a plain to-do list at first run: a new account meets Notes, Habits, Routines, Focus, Reviews, Time tracking and Locations all at once, and the method hints are preselected. The switches already exist (workspace Features, How you work), but a newcomer has to find them.

## What Changes

- A new account's default workspace starts with the core only: `notes`, `habits`, `time-tracking`, `focus`, `routines`, `reviews` and `locations` stored as off, `calendar` on. Demo sandboxes, existing workspaces and workspaces created later keep everything on. No new field: the existing `features` map.
- The start guide's third step becomes **Add more**, the same switches as Settings → Workspaces → Features; installing stays on the first-day checklist.
- **Simple lists** is preselected in "How do you want to work".
- What is off stays easy to find: Settings → Features starts with the workspace's switches, the sidebar's More group offers **Add features** while something is off, and the palette offers "Turn on {feature}" by name.
- The core is named in the docs (Workspace features, "The core") with a stability promise, and CONTRIBUTING says new features that a plain to-do list does not need sit behind a switch, off for new accounts.

## Capabilities

### Modified Capabilities

- `workspaces`: "Workspace features" (what a new account starts with).
- `first-run`: "Three-step first run" (Add more, Simple lists preselected).
- `settings-navigation`: "Features page" (the workspace's switches first).
- `app-shell`: "Sidebar structure" (Add features in More).

### New requirements in existing capabilities

- `command-palette`: "Turn on a feature that is off".

## Impact

- Server: `internal/auth` account creation, `internal/store` (`CoreFeatures`, `StartWithCore`).
- Web: `app/FirstRun.tsx`; three new strings in every locale.
- Scripts that test or show the optional features turn them on first (`scripts/lib/features.mjs`); the smoke test turns Reviews on through Add more.
