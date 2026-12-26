## Context

The Android picker currently applies the same workspace set before resolving any lists. The web publication already contains ordered Today, Upcoming and Inbox results for each workspace, plus projects and saved lists with owners.

## Goals / Non-Goals

Keep one locally configured widget with one combined task list. Preserve offline, pending, hidden, locked and partial-publication behavior. Keep task semantics in the web engine. Extend its existing widget publication with an optional count.

## Decisions

- Store workspace IDs by selected path in widget preferences. An omitted restriction follows All. An explicit empty set never widens. Read both older formats by applying their shared choice to each selected path. Keep fixed lists tied to their owner when chosen.
- Resolve each built-in from its own published slices before combining. Reuse existing ordering, completion keys, duplicate suppression and conservative counts. Only show a shared workspace heading if it applies to the whole selection.
- Proposals/view-workspace-picker compares A (expand a view to edit its workspaces) with B (wrapped choices under every selected view). The maintainer chose A so long workspace names stay visible and the sheet stays compact. Both use the settings rows and checkbox patterns from docs/design-patterns.md, one scroll region, a pinned title and Save, and workspace sections for projects and saved views. On wide screens the same rows use the kit’s centred dialog. This replaces the shared workspace strip and keeps one primary action, Save.
- Share Today’s header rendering and 44 dp ring. Its centre is the combined open count. Use today’s Statistics completions in the union of included workspaces once each, including pending ticks. The engine publishes an optional daily count per workspace while unlocked. A partial publication never borrows a wider count. Without reliable completion data show the count alone in a neutral track. Without a reliable open count omit the ring.
- Use the existing sheet redraw after Save so launchers that restore an old header receive the new choices. Both the heading and ring reopen the picker.

## Risks / Trade-offs

A workspace may disappear during editing. Reject empty explicit choices, never substitute All, and omit unavailable lists on save. Keep user drafts private to the sheet. The additive widget field has no server, operation, runtime dependency or container size impact.
