# Design

## D1. Won't do is the skipped closed state

A won't-do task is `completed_at` set and `skipped` true, the state a skipped occurrence already has. No op field is added, so every client that already reads `skipped` (lists, calendar, Done today, statistics, briefing, project health, digest, the assistant's completed queries, reuse lists) treats it right without change, and old clients show it as a completed task, which is the safe reading. Reopen already clears `skipped` (`planReopen`, `reopenTask`, the agent tools).

Concurrency: closing as won't do on one device and completing on another write the same two fields; last writer wins per field, so the task ends either done or won't do, never open. Offline it is one local batch like Complete.

## D2. Subtasks and series

Open subtasks close as won't do with their parent, as Complete closes them done (the "keep subtasks open" setting is honoured the same way). A task with a recurrence rule skips its current occurrence (`planSkip`), which is what "I will not do this one" means for a series; a series at its end closes as won't do.

## D3. Where it is offered

Next to Complete in the row menu and bulk bar (`bulkMenuGroups`), offered only while at least one selected task is open, and in the task page's menu above Delete. Native lists reach it through More actions, which opens the web row menu (native-row-menu); the native hold menu's 12 actions are not changed. No shortcut: `w` and the other letters near `c` are taken, and the action is rare.

## D4. Look

Faint title without a strike (the calendar already draws skipped this way), and a dash in the circle in place of the check, the same mark Obsidian draws for `[-]`. The accessible name of the row and of the circle says "Won't do"; the circle reopens as for a completed task. Interface budget: no chrome added; no new row property (the dash replaces the check); no new scroll region or sidebar destination.

## D5. Vault grammar

`taskLineRe` accepts `[-]` (Go and TypeScript). `Line` gains `Cancelled` (the box is `-`) and `CancelDate` (the `❌` value); `❌` moves from the kept-as-text markers to the value markers. A cancelled line is also `Done`. `LineFields` gains `cancelled` and reads the closing date from `❌` on a cancelled line (`✅` otherwise). `PrintLine` writes `- [-]` and `❌ <date>`. The view writes a skipped task that is not an occurrence record as cancelled with its local closing date. The merge sets `skipped` from `cancelled` together with `completed_at`; on a recurring line a cancelled tick moves the series on like a tick, and `sync.RecurringCompletion` writes a skipped occurrence record for the date it closes, so the date is not offered again.

The SilverBullet format keeps `[x]` for a won't-do task and never projects `cancelled`, so a won't-do task synced there is not turned into a done one.

Upgrade: a vault already holding `- [-]` lines reads them as won't-do tasks on its first sync after the update: in a project file they were not tasks before, so they are created closed (never open, so nothing appears in a list); in a whole vault likewise. The changelog says so.

## D6. CalDAV

Encode: `STATUS:CANCELLED` for a skipped closed task (with `COMPLETED` kept for its time, which clients ignore on a cancelled VTODO). Decode: `CANCELLED` sets `completed_at` (as today) and `skipped` true; `COMPLETED` sets `skipped` false. An override `STATUS:CANCELLED` keeps skipping the occurrence (unchanged).

## Data model

No new field. Image size and memory unchanged; no dependency.
