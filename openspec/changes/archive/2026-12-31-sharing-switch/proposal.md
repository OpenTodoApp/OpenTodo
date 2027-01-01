# Proposal

## Why

Someone who uses OpenTodo alone meets sharing on every project and task: Share, Assign, "Assigned to me", Publish. Issue #3743 asked for a "personal mode". The maintainer's answer there was no mode, but one switch beside the other features. The other parts people asked to hide are done: sidebar items (#3292), task fields (`task-fields`) and empty sections (`hide-empty-sections`). Sharing is what is left.

## What Changes

- **A ninth workspace feature, Sharing.** It is on everywhere, also for new accounts, so nothing changes at upgrade.
- **Off hides the ways to start sharing**: Share on a project and its menus, Assign, "Assigned to me", publishing a task or a note, inviting a habit partner, and Delegate while processing the Inbox.
- **What is shared stays visible.** A project with other people, a public link or a waiting invite link keeps Share; an assigned task keeps its assignee; a published page keeps its control. Nothing is deleted and no share is stopped.
- **The switch** is in Settings → Features, after Locations, and in Settings → Workspaces → Features.

Out of scope: a "personal mode" that switches several things at once; sharing off by default for new accounts; blocking sharing on the server (the switch is about the view, not permission); the members, groups and invites of a workspace, the server's accounts and agent accounts, which keep their Settings pages; "Waiting on someone", which needs no account; Desk, which has its own switch for the server; hiding Add section or locking a board (#4036), a compact sidebar (#3977) and renaming projects (#4075).

Not **BREAKING**: no op field, route, migration, environment variable or dependency. The server accepts one more key in the `features` map.

Roadmap: adds `sharing-switch` after `workspace-feature-switches` in ROADMAP.md.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workspaces`: "Workspace features" and "Workspaces settings page" count nine features; a new requirement "Sharing switched off".
- `settings-navigation`: "Features page" lists Sharing.
- `first-run`: "Full-page setup" keeps its eight tiles and leaves Sharing out.

## Impact

- `internal/sync/workspace_features.go`: the id `sharing`.
- `web/src/lib/sharingFeature.ts` and the controls that read it; `web/src/lib/features.ts` and the two settings pages.
- Docs: workspace features, Settings: Features, Sharing, API.
