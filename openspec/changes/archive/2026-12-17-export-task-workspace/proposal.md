# The workspace in the tasks CSV

## Why

GitHub issue #3127: the tasks CSV doesn't say which workspace a task belongs to, so an export of an account with several workspaces mixes them. The JSON export already has it: `workspaces` lists each one with its id, name and `default`, and projects and tasks carry `workspace_id` (null for the default; a task in a project follows the project).

## What Changes

- The tasks CSV of **Settings → Data → Readable copy** gets two last columns: `workspace` (the name) and `workspace_id`. They place a task the way the app does: a task in a project follows the project (a sub-project its root project), a subtask its parent task, else its own value; none, or a workspace the account is no longer in, is the default workspace.
- `docs/import-export.md` says so.

No new route, op field or environment variable; the file is still built on the device from the server's export. The CSV importer lists the two columns as ignored, so the file imports again as before.

## Out of scope

- The JSON export: it already carries the workspaces and each row's `workspace_id`, in the shape the importer reads.
- The notes CSV, and reading the columns on import (an import goes into the workspace chosen in its preview).

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `readable-export`: the tasks CSV names each task's workspace.
