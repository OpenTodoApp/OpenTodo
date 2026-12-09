## Why

Sidebar navigation can carry the last list’s scroll position into a different list. On a long destination list, the user lands partway down it.

## What Changes

- Re-measure Quick Add below the current list header when sidebar navigation replaces the header, so both existing add entry points remain visible. This restores the existing task-list-presentation requirement.
- Start the destination at the top when navigating via the Tasks sidebar or its drawer.
- Retain the current position when reselecting the same address.
- Keep the existing task return, history and in-page navigation behavior outside this change.

This is a follow-up to the navigation sequence reported in #2212 and does not advance a separate roadmap item.

## Capabilities

### Modified Capabilities

- `app-shell`: Define the scroll position for sidebar destinations.

## Impact

Web navigation only. No dependencies, storage or sync changes.
