# Proposal

## Why

GitHub issue 3476: priority names are personal but the same in every workspace. Workspaces often serve different purposes, and the same four levels mean different things in each: in a personal workspace P1 is "Urgent", in an "Orders" workspace P1 is "Paid" and P2 "Deposit". Today the person has to pick one set of words that fits nowhere well, or use labels instead of the priority they already sort and filter by.

## What Changes

- **Names per workspace, inherited by default.** Each workspace's settings page (Settings → Workspaces → a workspace → General) gains a **Priorities** card with the same four fields as Settings → General → Priorities. An empty field inherits the name from Settings → General → Priorities, which the field shows as its placeholder. A Reset action empties the four fields of that workspace only.
- **The current workspace decides.** Wherever a priority level is shown, the app uses the current workspace's name for it, else the general name, else the default. In All workspaces the general names apply.
- **Personal, synced, offline, encrypted.** One new field of the user's preference row holds the overrides of every workspace: they reach every device of the person, apply offline at once, are never seen by the other members of the workspace, are part of the export, and are encrypted for an account with end-to-end encryption, like the general names.

Not **BREAKING**: one additive op field, no environment variable.

## Out of scope

- Names chosen by the workspace's owner for every member: names stay personal, as today.
- In All workspaces, showing each task's level with its own workspace's names: a list there mixes workspaces, and one set of names keeps groups and pickers consistent.
- Per-workspace colours, more or fewer levels, names per project.
- Server-written text, the CLI, MCP, CalDAV and the vault keep numbers, as today.

## Roadmap

Enhancement of the shipped `priority-names` capability (ROADMAP-1.0 milestone 0.21, item `priority-names`); no new roadmap item.

## Capabilities

### Modified Capabilities

- `priority-names`: names per workspace and where they are set.
- `end-to-end-encryption`: the per-workspace names join the encrypted fields.

## Impact

- **Data model and op schema:** `user_prefs` gains `workspace_priority_names` (string, default `""`, content): a JSON object from workspace id to four names. Additive in `internal/sync/ops.go` `Schema`; the generated op schema and `internal/e2ee` content list follow.
- **Client:** `web/src/lib/priority.ts` resolves the names for the current workspace; `DateTimePrefsProvider` passes the workspace; a Priorities card in `WorkspaceGeneral.tsx`, reusing `PrioritiesView`.
- **Docs:** `docs/priorities.md` "Other names in a workspace", `docs/e2ee.md`; changelog fragment.
