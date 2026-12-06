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

The shell's route effect calls `recordList(route)` on every route change, beside `settleTrail`. It writes only a list (D2), and only while the start view is `last`: one point read of `startView`, then one `put` of `lastList`, with no table read. A device that never chooses Last used writes nothing. Native shells re-run their publishers on any `meta` change (`startShellPublishers`); narrowing that query to the keys it reads was not cheap (they are read across modules, and Dexie re-runs a range query that excludes one key on a write to that key), so with Last used each list opened wakes them once, debounced.

One list for the device, not one per workspace: a workspace switch from a project, label or view goes to the Inbox (`routeAfterSwitch`), which is then the last list, so a per-workspace memory would only ever hold the Inbox. The launch checks the one list against the current workspace instead (D4).

At launch the shell renders the root (the Inbox) before the start view opens. The shell does not record the root while its launch start view resolves (a `launching` ref around `openStartView`), so that root never replaces the list it is about to reopen.

## D4. Reading and fallback

`resolveStartView` reads `last` as `lastList()`: the stored list, re-checked against the shape of D2, then for an entity: the row exists, is not deleted, a project is not archived, and it belongs to the current workspace. `openStartView` then treats a list whose feature the current workspace switched off (`ROUTE_FEATURES`: the calendar pages) as gone. The Loop home has no switch, so it always reopens. A project left or removed from a share is purged from the device (`project-sharing`), so it has no row. Anything else is `null`, and the Inbox opens with `removed: false`: no notice, and the choice stays Last used (unlike a deleted saved start view, the choice itself is not broken).

## D5. Scope

Unchanged: the shell applies the start view once per launch and only at `/`, after `?task=`, `?note=` and `?project=` addresses have opened their item. A native shell or the installed app opening fresh loads `/`; a deep link, a notification tap and a reload of another page keep their page. The sidebar's Tasks space opens the start view too, so with Last used it returns to the last task list after Notes.

## D6. Interface budget

One `<option>`, "Last used" (`context: 'start view'`), first in the existing select and above its groups, since it is not a built-in view. No new row, chrome, scroll region, sidebar destination, shortcut or helper text. The phone UI (`web/src/phone`) does not read the start view: launch runs in the shared shell, so phone needs no change.

## D7. Data model, size, memory

No op, field, table or migration: one meta row holding one small object. No dependency; about 1 KB of first-load code.
