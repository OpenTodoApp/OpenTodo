## Context

The Android picker currently applies the same workspace set before resolving any lists. The web publication already contains ordered Today, Upcoming and Inbox results for each workspace, plus projects and saved lists with owners.

## Goals / Non-Goals

Keep one locally configured widget with one combined task list. Preserve offline, pending, hidden, locked and partial-publication behavior. Do not change the bridge or task semantics.

## Decisions

- Store workspace IDs by selected path in widget preferences. An omitted restriction follows All. An explicit empty set never widens. Read both older formats by applying their shared choice to each selected path. Keep fixed lists tied to their owner when chosen.
- Resolve each built-in from its own published slices before combining. Reuse existing ordering, completion keys, duplicate suppression and conservative counts. Only show a shared workspace heading if it applies to the whole selection.
- Proposals/view-workspace-picker compares A (expand a view to edit its workspaces) with B (wrapped choices under every selected view). Both use the settings rows and checkbox patterns from docs/design-patterns.md, one scroll region, a pinned title and Save, and workspace sections for projects and saved views.

## Risks / Trade-offs

A workspace may disappear during editing. Reject empty explicit choices, never substitute All, and omit unavailable lists on save. Keep user drafts private to the sheet. No server, schema, runtime dependency or container size change.
