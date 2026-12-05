# Proposal

## Why

Issue [#2029](https://github.com/OpenTodoApp/OpenTodo/issues/2029) asks for fields at two higher levels: a workspace's, and a global one "in user/instance settings" that every project inherits. Slice 1 (`workspace-fields`, #2079) gave the owner of a workspace fields for every project of that workspace. Someone who keeps `Client`, `Effort` or `Billable` in Personal, Work and a client workspace still defines them once per workspace, and the copies drift apart again, one level up.

## What Changes

- A field can apply to **every project** of the person, in every workspace: a global field. It is listed first, before the workspace's, the inherited and the project's own fields, and works everywhere a project field works: the panel, columns, badges, filters, sorting, routine filters, the export, the REST API and the assistant and MCP tools.
- A global field is a workspace field (an empty `project_id`) whose `workspace_id` is `"*"`, read as "every workspace". No op field is added. It lives in the person's personal sync scope, like a workspace field, so it works offline and converges per field; only the person defines and sees it. A project someone else shared with them gets none.
- Settings → Data → Projects gains a **Fields** row with a **Fields…** button that opens the existing Fields dialog for every project. A workspace's and a project's Fields… dialog list the global fields first, read-only, under "For every project".
- Names stay unique across everything that applies: a global field cannot take a name of a workspace field or of a project field of the person's own projects, and neither can take a global field's name. The 30-field limit counts global fields on every project.
- REST: `POST /api/v1/fields` accepts `"workspace_id": "*"`. A token limited to workspaces reads global fields and cannot change them.

No new environment variable, no migration, no new or renamed op field. Not **BREAKING**. A client from before `workspace-fields` ignores a definition without a project; a client from `workspace-fields` reads `"*"` as a workspace it does not have, so the field applies nowhere there instead of in a wrong workspace.

**Out of scope**: fields that the server's owner imposes on every account of the instance (they would write definitions into other people's data and need a scope every account reads; see the design); workspace fields that the other members of a shared workspace see and edit (needs a workspace sync scope, `workspace-fields` D6); a per-project or per-workspace opt-out of a global field; merging same-named fields; global fields in the time-tracking CSV and the `ot vault` export.

ROADMAP.md: a `global-fields` row beside `workspace-fields` (0.20 "Everywhere").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `custom-fields`: "Field definition entity" and "Values follow the task's project" cover global fields. New requirements: "Global fields", "Names and limits across every project", "Global fields in the Fields dialogs", "Global fields in the API and tools".

## Impact

- **Shared logic**: `ApplicableFields` (Go) and `applicableFields` (TS) list global fields first for the person's own projects; the placement gains `Mine`/`mine`; the shared vectors `web/src/lib/fields.vectors.json` and `web/src/lib/filter/evaluate.vectors.json` gain global cases; `internal/filter` applies them.
- **Server**: `internal/httpapi/fields.go` (create with `"*"`, name and limit checks), `internal/sync/reach.go` (read, never write, under a reach), `internal/importer` (an import into a chosen workspace keeps `"*"`).
- **Web**: `lib/fieldTree.ts`, `lib/fields.ts`, `app/FieldsDialog.tsx`, `app/ProjectsSettings.tsx`, `lib/settingsCopy.ts`, the catalogs.
- **Docs**: `docs/custom-fields.md`, `docs/api.md`, `docs/mcp.md`, the changelog.
- Issue: Refs #2029 (shared workspace fields and instance-wide fields stay open).
