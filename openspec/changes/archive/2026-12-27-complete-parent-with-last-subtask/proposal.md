## Why

When the last open subtask is completed, the parent stays open and a prompt offers to complete it with Enter. People who use a parent only as a container for its steps confirm every time, and on a phone, in the task panel or through an assistant there is no prompt at all, so finished parents stay open (GitHub issue #3731, from a person moving from OmniFocus, which has this option).

## What Changes

- A synced preference `user_prefs.complete_parent`: empty (default, the prompt as today) or `auto`.
- Settings → General → Tasks gets a second switch, **Complete parent after subtasks**, off by default, under **Complete subtasks with parent**: the same card and pattern, no new screen.
- With `auto`, completing the last open subtask also completes its parent in the same batch, and the parent's parent when that was its last, so one Undo reopens them all. A repeating or habit parent stays open; deleted subtasks do not count; a repeating subtask that rolls forward finishes nothing.
- Followed by completions in the apps (lists, the panel, keys, bulk, the phone apps through the shared engine) and by the agent tools' `complete_tasks` (MCP, REST agent routes, `ot`). Rules, routines, CalDAV and public pages keep completing only what they name.

## Capabilities

### Modified Capabilities
- `subtasks`: the parent can complete with its last subtask.

## Impact

`internal/sync/ops.go` Schema (`user_prefs.complete_parent`, additive) and the generated op schema; `internal/sync/cascade.go`, `internal/agenttools` (`complete_tasks`); `web/src/lib/ops.ts` (`planParentsCompleted`), `undoActions.ts`, `bulk.ts`, `subtasks.ts`, `userPrefs.ts`, `settingsCopy.ts`, `web/src/app/TasksSettings.tsx`; the subtasks guide. Off by default, so nothing changes for anyone who does not turn it on.

Out of scope: the on-device assistant, automation rules, routines, CalDAV and public pages. Advances no ROADMAP.md item.
