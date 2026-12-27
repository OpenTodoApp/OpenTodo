## Why

A desktop client can ask for a saved list's tasks but must reproduce the parser, workspace inheritance and availability rules while someone edits a filter or browses tasks. Tokens restricted to workspaces cannot yet read the results of their own lists. This follows up on #2957 and the REST integration work in #2764. It has no separate ROADMAP.md row.

## What changes

- Let a client ask for tasks by effective workspace and request derived state alongside a task list.
- Evaluate an unsaved query using the saved list evaluator.
- Limit both saved and unsaved reads to the workspaces of the token, including name lookups.

## Out of scope

No new filter syntax, changes to /me, MCP, writes, screens or sync.
