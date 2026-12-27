# Search and Statistics in the current workspace

## Why

GitHub issue #3209: in a workspace, Ctrl+K lists tasks from every workspace and Statistics count every workspace, while the workspaces spec says every view, count and search shows the current workspace only. The spec's own scenario "Palette crosses workspaces" contradicted that rule.

## What Changes

- The command bar searches the current workspace's tasks and projects only. In All workspaces it searches every shown workspace and names each result's workspace, as before (all-workspaces D7). Chosen by pixari on 2026-12-20 ("Only the current workspace").
- Statistics (tiles, charts, time entries and their export) and the assistant's statistics block count the current workspace, or every shown workspace in All workspaces. This already was the requirement; the code read every row.

No op field, no route, no environment variable.

ROADMAP.md: none (a fix from an issue).

## Capabilities

### Modified Capabilities

- `workspaces`: the palette scenario now follows the current-workspace rule.
