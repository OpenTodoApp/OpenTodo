# Design

## Context

`workspace-fields` (archived 2026-11-25) made a field without a project a workspace field: its `workspace_id` names the workspace (null is the default), it lives in the owner's personal scope, and the resolvers (`ApplicableFields` in `internal/sync/fields.go`, `applicableFields` in `web/src/lib/fieldTree.ts`) list it first for the person's own projects in a workspace they own, through a placement (`FieldPlace` / `fieldPlace`). The placement already reaches every reader: the panel, columns, badges, filters, sorting, routine filters, the definition checks, REST and the tools.

Issue #2029 also asks for global fields "in user/instance settings" that every project inherits.

## Goals / Non-Goals

**Goals:**
- Define a field once for every project of the person, in every workspace, with the offline behaviour, convergence and reach of a workspace field.
- Add no op field, change no existing definition or value.

**Non-Goals:**
- Fields the server's owner imposes on every account (D5).
- Fields shared with other members (workspace-fields D6), per-project or per-workspace opt-out, merging same-named fields.

## Decisions

### D1. A global field is a workspace field of the workspace `"*"`

- A definition with an empty `project_id` and `workspace_id` `"*"` is a global field. `"*"` reads as "every workspace" (`AllWorkspaces` in Go, `ALL_WORKSPACES` in TS). No workspace id is `"*"`: ids are generated and `ValidEntityID` refuses `*`.
- It is written in the author's personal scope like every workspace field (no `project_id`, so `scopeOfProject` resolves to the personal scope); `workspace_id` never changes after creation.
- Older clients: one from before `workspace-fields` ignores a definition without a project; one from `workspace-fields` reads `"*"` as a workspace it does not have and, by its own rule (an unknown id is not read as the default), applies the field nowhere. Neither misplaces it nor offers to edit it.
- Rejected: a new boolean op field (`field.everywhere`). It is additive, but a `workspace-fields` client would read such a field (null `workspace_id`) as a field of the default workspace and offer to edit it there.

### D2. The placement says which projects are the person's

- The placement gains `Mine(projectID)` / `mine(projectId)`: false for a project someone else shared with the person (the `foreign` set slice 1 already builds), true otherwise. `Owns("*")` / `owns('*')` is always true: the person owns their global fields.
- `ApplicableFields` / `applicableFields` with a placement: the live global fields when `Mine(project)`, in position order then id; then the workspace's fields; then the inherited and own definitions, unchanged. Without a placement neither global nor workspace fields are read.
- `WorkspaceFields("*", place, defs)` returns the global fields, so the workspace code paths (dialog list, reorder, option rename, value counts) take `"*"` as one more workspace whose projects are all of the person's own projects.
- Routine filters: `filter.Context.FieldPlace` gains `Mine`; `applies` matches a global field on every project that is `Mine`. The device's `queryMatcher` uses `applicableFields`, so it follows.
- The shared vectors gain cases: global fields first, before the workspace's; global fields on a project in a workspace the person does not own; none on a project someone else shared; none for the Inbox; none without a placement; deleted global fields.

### D3. Names and limits

- A global field's name is unique, ignoring case, among the live global fields, the live fields of every workspace the person owns, and the own live fields of every project of theirs. The message names the workspace or the project.
- A workspace field's name may not be a global field's name ("from every project"); a project field's name may not be one either (it is in the applicable set).
- Limit: at most 30 global fields; adding one is refused when any project of the person already has 30 applicable fields, naming the project. A workspace field counts the global fields: global plus the workspace's own at most 30.
- Clashes from offline edits on two devices are shown, never repaired, as for workspace fields.

### D4. Where it is managed

- Settings → Data → Projects gains one row, **Fields**, with **Fields…**, opening the existing dialog in global mode: its own fields with add, rename, options, reorder and delete. It is in the Projects section because it is about every project, and it needs no workspace vocabulary for people with one workspace.
- A workspace's and a project's dialog list the global fields first, read-only, under "For every project", with one line saying they are edited in Settings → Data.
- Interface budget: one settings row; one read-only group in two dialogs; no chrome row, sidebar destination, scroll region or shortcut.

### D5. Why not instance-wide fields first

The issue offers "user/instance settings". Fields the server's owner sets for every account would add definitions to projects in other people's personal data, which no other setting does, and would need a scope every account reads (the server has only personal and project scopes). Per-account global fields need neither, serve the single-user server (where the account is the instance) fully, and keep the path open: a later instance scope can reuse the `"*"` resolver step with another source of definitions.

### D6. API, tools, export, import, reach

- `POST /api/v1/fields` takes `"workspace_id": "*"`, like a workspace the caller owns. Every other rule of a workspace field applies (both or neither refused, immutable `workspace_id`, name and limit checks).
- `list_projects` lists a project's global fields first, each with `workspace_id` `"*"`.
- The export carries `"*"`. Importing keeps it: neither the workspace mapping of an own export nor an import into a chosen workspace rewrites `"*"`.
- A token limited to workspaces (`token-workspaces`) reads global fields, which apply to projects in its workspaces, and is refused (`token_restricted`) when it writes one.

### Data model, size and budget

- **Data model:** no new op field; a new value, `"*"`, of the additive `field.workspace_id`. No migration.
- **Size:** a few hundred lines of Go and TS, no dependency; the dialog stays lazily loaded.

## Risks / Trade-offs

- **[A sentinel value in an id field]** → One named constant on each side, one test per side, and the field's schema comment says so. It keeps older clients correct (D1), which a boolean would not.
- **[People expect the server's owner to set fields for everyone]** → Out of scope, with the reason in D5 and the proposal.
- **[Existing same-named fields block a global field]** → The check names the workspace or project; rename or delete it first.
