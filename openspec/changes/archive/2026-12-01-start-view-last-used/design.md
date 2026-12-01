# Design

## D1. Per device, not synced

The last list lives in the device's `meta` table under `lastList`, beside `startView`, and is never an op. Reasons:

- The start view itself is per device (`custom-views`), so Last used belongs with it: a phone on the shopping list and a laptop on Today is the point.
- A synced field would be written on every navigation, so each page change would become an op on every device, and two devices would keep overwriting each other's place.
- No op schema change, nothing to converge: the meta table is cleared with the rest of the device's copy on sign-out.

## D2. What counts as a list

`listOf(route)` keeps a fixed set: the built-in task lists (`inbox`, `today`, `upcoming`, `someday`, `anytime`, `completed`, `assigned`, `next`, `waiting`, `loop`), the overviews (`projects`, `labels`, `views`), the calendar pages (`day`, `week`, `month`, `quarter`, `plan`, `year`) without their date, so they reopen on today, and the entity lists `project`, `label` and `view` with their id. Every other route is not remembered, which keeps the list underneath as the last one: the task page opened from a list, Settings, the new view's query (`filter`), Help, Notes, Focus, the reviews, triage, display mode. Search and dialogs are overlays, not routes, so they never count. The Loop's guided move reopens the Loop home.

Overviews count so that a later All projects start view (#2302) is the same kind of entry: a built-in start view `projects`, with nothing here to undo.

## D3. Recording

The shell's route effect calls `rememberList(route)` on every route change, beside `settleTrail`. Writes run in one queue and skip an unchanged value. A project, label or view is filed under its own workspace (`workspaceOfEntity`), because opening another workspace's entity shows the page before the device switches; any other list under the current workspace. Switching workspaces on a page both workspaces show (Today) records it for the new workspace.

At launch the shell renders the root (the Inbox) before the start view opens. `openStartView` holds the queue until it has read the last list and navigated, so the root never replaces the list it is about to reopen.

## D4. Reading and fallback

`resolveStartView` reads `last` as `lastList()`: the current workspace's entry, re-checked against the shape of D2, then for an entity: the row exists, is not deleted, a project is not archived, and it still belongs to the current workspace. A project left or removed from a share is purged from the device (`project-sharing`), so it has no row. Anything else is `null`, and the Inbox opens with `removed: false`: no notice, and the choice stays Last used (unlike a deleted saved start view, the choice itself is not broken).

## D5. Scope

Unchanged: the shell applies the start view once per launch and only at `/`, after `?task=`, `?note=` and `?project=` addresses have opened their item. A native shell or the installed app opening fresh loads `/`; a deep link, a notification tap and a reload of another page keep their page. The sidebar's Tasks space opens the start view too, so with Last used it returns to the last task list after Notes.

## D6. Interface budget

One `<option>`, "Last used", first in the Built-in group of the existing select. No new row, chrome, scroll region, sidebar destination, shortcut or helper text. The phone UI (`web/src/phone`) does not read the start view: launch runs in the shared shell, so phone needs no change.

## D7. Data model, size, memory

No op, field, table or migration: one meta row holding one small object per workspace. No dependency; about 1 KB of first-load code.
