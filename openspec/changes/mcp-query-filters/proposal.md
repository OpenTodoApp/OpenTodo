# MCP query filters and lookups

## Why
The assistant could not read finished tasks or the app's Unfinished and In Progress views through `list_tasks`, could not filter by assignee or more than one label, could not limit `search_tasks` to a project, and had no read tool to discover assignable people or field definitions.

## What Changes
- `list_tasks` gains `completed` (and `done` alias), `unfinished`, `in-progress` and `overdue` views.
- `list_tasks` gains an `assignee` filter (id, email, name or `me`) and accepts one or more labels (all required).
- `search_tasks` accepts `project_id`.
- `list_tasks` returns each task's `title` at the top level as well as in `untrusted_text`.
- Add read tools `list_members(project_id)` and `list_fields(project_id?)`, including the built-in completion field definitions.
