# Sub-projects from the CLI

## Why

GitHub issue #3080: `ot` can create a project and move tasks into it, but it can't put that project under another one. `ot project move` moves a project between workspaces. The REST API and the web app already set a project's `parent_id`, and `ot project list --json` already shows it.

## What Changes

- `ot project add <name> --parent <project>` creates a sub-project of an open project (name, id or unique id prefix). It follows its parent's workspace and doesn't take `--workspace`.
- `ot project edit <ref> --parent <project>` moves a project under another one, last among its new siblings, as the web app's **Move to** does. `--parent none` moves it to the top level, and the server keeps its workspace (issue 544). The flag combines with the edit's other flags.
- Before any write, the CLI refuses an archived parent, the project itself and one of its own sub-projects (exit 2). The server checks the tree again.
- `--parent` of a project command completes project names. `docs/cli.md` says how to use it.

No new route, op field or environment variable: the CLI sends `parent_id` (and `position` on a move) through the existing `POST /projects` and `PATCH /projects/{id}`.

## Out of scope

- `ot project list` showing the tree: `--json` already carries `parent_id`.
- Moving a project's tasks along: a move changes only the project.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `cli-client`: sub-projects with `--parent` on `ot project add` and `ot project edit`.
