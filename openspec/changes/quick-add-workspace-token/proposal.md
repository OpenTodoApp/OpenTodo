# Quick add: a token for the workspace

## Why

Quick add always files a task into the current workspace ([issue #2120](https://github.com/OpenTodoApp/OpenTodo/issues/2120)). Someone capturing a work idea on their phone while the app is in "Personal" has to switch workspaces, add the task, and switch back, or add it in the wrong place and move it later. In All workspaces, quick add files into the default workspace's Inbox unless a project is picked, so there is no way to type a task straight into another workspace's Inbox at all.

Every other place a task can go is reachable from the line (`#project`, `@label`, `&person`, and `/section` proposed in #2222). The workspace is the one destination that is not.

This change is a **proposal**: the sigil, how it resolves, and what happens when the line also names a project of another workspace are product decisions. `design.md` lays out the options and recommends one. The specs below are written for the recommended shape so it can be applied once the maintainer picks it.

## What Changes (recommended: a `%Workspace` token)

- **`%name` names a workspace.** A whitespace-separated token of `%` followed by a letter or digit names one of the account's workspaces by name, folded like a project name (case, accents, spaces, `-` and `_` ignored): an exact name first, then a unique prefix. `%Work`, `%side-hustle`, `%fam`. It is read only on an account with two or more workspaces. `%` alone, inside a word (`50%`, `100%off`) or in a link is text.
- **It files the task in that workspace.** With no `#project`, the task goes to the named workspace's Inbox, or stays in the field's own project when that project is already in the named workspace. It is the only way a quick-add line acts outside the current workspace.
- **The line's other tokens follow it.** `#project` resolves among the named workspace's projects, in either order (`%Work #Website` and `#Website %Work` agree); `@label` resolves among its labels and a new label is created there; `&name` keeps resolving among the members of the target project. A `#name` that names no project in that workspace stays in the title with a grey chip, and the task goes to that workspace's Inbox: the explicit workspace wins and no word is lost.
- **Preview and suggestions.** A dismissible chip shows the workspace's mark and name. Typing `%` lists the workspaces, narrowed as typed, with no Create entry. A `%name` that names none, or several by prefix, gets a grey chip like a `#name` miss. The command bar's Add mode shows a Workspace row when the line sets one.
- **Same grammar on the server.** The Go parser and the shared vectors learn the token; `POST /api/v1/quick-add/parse` answers an additive `fields.workspace_id` and `unmatched_workspaces`. A caller that passes no workspaces (routines, `ot add --natural` until it opts in, notes' Make tasks) keeps `%` as text.
- **Language independent.** The sigil needs no vocabulary in any language; only the chips and the Workspace row are new strings in each catalog.

Not **BREAKING**: no op field, route, environment variable or dependency is added. A task's `workspace_id` and a label's `workspace_id` already exist and are written in the task's creating batch, offline, as today.

## Out of scope

- Reading `%` while editing a title in the task panel, inline editor or triage: moving an existing task between workspaces stays with Move (design.md, D7).
- Subtask lines (a subtask follows its parent), routines, notes' Make tasks and Make habits, email and share capture.
- `ot add --natural`, the Android capture notification, the Obsidian plugin and the browser extension's own UI: they keep `%` as text until they pass workspaces (the extension gets the fields from the parse route already).
- Spoken "workspace <name>" in voice capture (design.md, Q3).
- A new tool button on the phone sheet or a new field button in a list (design.md, Q2).
- Changing how `#project` resolves without a `%` token (design.md, option C).
- `#Workspace/Project` paths (design.md, option B: rejected).

ROADMAP: adds a **Next** row for issue #2120.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: ADDED "Workspace token" (grammar, resolution, scope of the other tokens, chips, suggestions, misses, the command bar row, where it is not read).
- `workspaces`: ADDED "Quick add into another workspace" (the one exception to "quick add acts on the current workspace only", Inbox per workspace, labels, offline and convergence).
- `http-api`: ADDED "Quick-add parse route reads the workspace token" (additive `fields.workspace_id` and `unmatched_workspaces`).

## Impact

- `web/src/lib/nlp` (`attributes.ts`, `parse.ts`, `suggest.ts`) and `internal/quickadd` (`attributes.go`, `parse.go`): `Context.workspaces`, each project's resolved workspace, the `workspace` chip and result field. `web/src/lib/nlp/quickadd.vectors.json`: a new block of cases.
- Web app: quick add's parse context (`QuickAdd.tsx`) passes every workspace's projects with their workspace and the workspace list; label lookup and creation by the target workspace; the chip, the `%` suggestions, the Workspace field row; one task-creation path (`ops.ts`) taking an explicit workspace.
- Server: `internal/httpapi/quickadd.go` passes the account's workspaces and each project's workspace.
- Docs: `docs/quick-add.md` token table, the keyboard cheat sheet's quick-add syntax row, `docs/workspaces.md`.
- Catalogs: about five new strings.
