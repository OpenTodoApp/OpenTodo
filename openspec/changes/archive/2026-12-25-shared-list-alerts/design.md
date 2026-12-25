## Context

The sync engine hands events to notify sinks after a batch commits (`internal/notify`): the bell (`InApp`), Web Push (`internal/push`) and the delivery channels. Shared projects live in `project:<id>` scopes; a person's per-project preferences live in their personal `project_prefs` row (feed seen time, display options, review cadence). Updates already counts "someone else changed this list" for the unread dot, leaving out pure moves.

## Decisions

### D1. The switch is a personal project preference
`project_prefs.notify_changes` (bool, default false), declared once in the op schema. The row always resolves to the author's personal scope, so the switch syncs to their own devices, converges by last writer wins and is invisible to other members. Offline, flipping it is an ordinary op that reaches the server with the next sync; until then the server keeps the old value. The project menu shows a check item **Notify me of changes** on shared projects only, for every role (a viewer may want to follow a list too). It names the list the person sees: a task counts for the project in its `project_id`, also inside a shared tree.

### D2. What counts as a change
In a committed batch, for each task change in a `project:` scope: created, deleted, completed or reopened, or any other field change, except when the only fields are the ones that place it (`position`, `parent_id`, `section_id`), like the unread rule of `activity-feed`. A new comment (a `comment` change with `created_at`) counts for its task. A batch's author is never told about their own changes. The recipients are the accounts that can still see the scope, have the switch on for the task's project and are not the author. Names follow the existing rules: never an email address in a push.

### D3. One event per recipient and list per batch
`sync` emits `notify.ListChanged{RecipientID, ProjectID, ProjectName, ActorID, ActorName, TaskIDs}` once per recipient and list in a batch. Sinks that do not handle it ignore it (the `Multi` fan-out). The work is one indexed query for the switched-on prefs of the touched projects, so a batch in a list nobody follows costs one query.

### D4. The bell groups per list while unread
`InApp` keeps at most one unread `list_changed` notification per recipient and list. A new event merges into it: actor names (up to 5, newest first), distinct task ids (up to 50; the count stops there), the newest time; it moves to the top. Once read, the next change starts a new entry. The entry reads "Anna changed 3 tasks in Groceries" ("Anna and Ben…" for two, "Anna and 2 others…" for more) and opens the list, or the task when only one changed.

### D5. Push waits for the list to be quiet
The push sink collects events per recipient and list in memory and sends one push 2 minutes after the first one, with everything gathered by then; a later change starts a new window. A restart drops a pending window: pushes are best effort, as the other categories, and the bell keeps the change. The payload is `{type: "changes", projectId, actorName, others, count, taskIds (up to 5), title?, titles?}`: `title` (the list's name) and `titles` (task titles) only when the device opted in to titles, the account is not end-to-end encrypted and the value is readable. Away periods silence it like every push. The device shows the list's name as the title (from the payload or its local store, else "A shared project changed") and "Anna: Milk, Bread +1" as the body, with the titles read locally when the payload has none; it opens the list, and with the app in front no system notification is shown. One tag per list, so a newer push replaces the older one.

### D6. No per-device category
Every other push has a per-device choice because it has no other opt-in. Here the per-list switch is that opt-in; a second switch per device would ask the same question twice. A device without push enabled gets nothing, as for every category.

## Data model

One additive field, `project_prefs.notify_changes` (bool, default false). Bell entries are server-side account data (the `notifications` table, no migration: the kind and payload are free-form). No new route, no new environment variable.

## Interface budget

One check item in an existing menu group; no new chrome, property, sidebar destination, scroll region or shortcut. No new screen or pattern: the item is a check like "Billable tasks", so no workbench proposal is needed.

## Risks

- Noise in a busy list: the grouping (D4, D5) and the opt-in per list keep it to one entry and at most one push per list every 2 minutes.
- Memory for pending pushes: one small entry per recipient and list for 2 minutes, bounded like the status cooldown table.
- Image size and memory: no dependency.
