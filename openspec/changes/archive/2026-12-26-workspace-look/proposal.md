# Your look in each workspace

## Why

People who keep separate workspaces for home, work and other parts of life see the same app in all of them (GitHub issue #3478). Workspace colours and icons are small marks; switching themes or background pictures by hand on every switch is tedious. A workspace that looks different is recognised at a glance, and a tab title that names it tells two browser tabs apart. Background pictures per workspace were also an open question of #2973.

## What Changes

- Settings → Workspaces → *a workspace* → General gets a section **Your look in *Work***, for every member, owner or not: **Light theme**, **Dark theme**, **Background picture** and **Tab title**, each starting as "Same as Appearance", and **Reset** to drop them all. The maintainer chose this place (alternative A of the prototype, 2026-12-26) over a "For: workspace" switch on top of Appearance (B) and an automatic look from the workspace colour (C).
- Each theme row lists "Same as Appearance" first, then the themes of its kind that Appearance offers (OpenTodo's, the built-in palettes, the server's and the person's own). While the workspace is current, its chosen theme replaces Appearance's choice for that side; the mode, the accent, the density and every other appearance preference stay Appearance's.
- The background picture of a workspace is chosen, changed and removed like Appearance's (same file rules, Off, Veil, Header), kept on this device only. While the workspace is current, its picture replaces Appearance's; "Same as Appearance" is its default.
- The tab title names the workspace in the browser tab ("Today – Work" instead of "Today – OpenTodo"), and in an installed app's window title.
- Personal: theme choices and titles are synced to the person's own devices as two additive `user_prefs` fields (`workspace_themes`, `workspace_titles`), never shown to other members. "All workspaces" uses Appearance.

Not **BREAKING**: two additive `user_prefs` fields, no new environment variable, no change to the op log format. Older clients ignore the fields and show Appearance everywhere.

## Out of scope

- An accent, mode, density or text size per workspace.
- A look the owner sets for every member of a workspace.
- Syncing background pictures (they stay on the device, as today).
- The native tab bar and widgets follow the colours the page applies, as today; no native code changes.

ROADMAP: not on the roadmap (a small evolution of themes and workspaces). GitHub issue #3478.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workspaces`: ADDED "Your look in a workspace".
- `app-shell`: MODIFIED "Page changes are announced" (the workspace's tab title).
