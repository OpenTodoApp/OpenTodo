# Design

## Context

- **Reminders are personal.** `scope.go` sends every `reminder` op to the author's personal scope ("a reminder on a task in a shared project still belongs to its creator only"). The scheduler (`internal/push/service.go`) reads due reminders from `user:*` scopes only and pushes to that user's devices; channels get the same firing (`notification-channels` "Reminders through channels"); shells schedule the device's coming reminders from local data (`native-shells`). The MCP tools say it outright: "Reminders are personal … no other member sees them".
- **Reminders are ops but not content.** `kind`, `offset_minutes`, `fire_at`, `delivered_at`, `dismissed_at`, `urgent` and `radius_m` are plaintext even for an end-to-end encrypted account. Shared projects are plaintext; an encrypted account can be a member of another account's shared project (`end-to-end-encryption`).
- **Relative reminders on shared tasks already need care.** The device that changes a due date recomputes the reminders it holds, in the same batch. Another member's personal reminders are out of its reach, so each device recomputes its own after a pull (`followSharedDueChanges` in `web/src/lib/reminders.ts`).
- **The assignee is a plaintext synced field** (`task-assignment`), rotation moves it on completion, and departure unassigns by server-authored ops. So "who does this task" is known on every member's device, offline included.
- **Push categories** ([#2550](https://github.com/OpenTodoApp/OpenTodo/pull/2550), `push-categories`): every push has a category in `type`; each device chooses its categories; `reminder` is on by default. Channels use the same events.
- **Shared routines** (`routines-shared`, #741): the precedent for "a thing of the project that acts for members". Their D3 and D7 keep personal data out of the project's world; their notify step reached only the run-as person until `routines-shared-email` added per-member delivery with a per-member stop.

What the issues ask: #2322, "When a task is created in a shared project and a reminder is configured, all project members should receive that reminder by default. However, if the task is explicitly assigned to a specific person, the reminder should only be sent to the assigned person." #2407: "reminder[s] are not transferred to the other person. Each individual must create their own reminder."

## Options

### A. Reminders follow the assignee

Every reminder on a task of a shared project also reaches the task's assignee. No new control.

- **Privacy:** changes the meaning of every reminder already set. Ana's "remind me at 7:00 to chase Ben about this" starts waking Ben. Her reminder times become his notifications, so he learns when she plans to look at the task. A personal reminder must stay personal; A breaks the promise in `docs/sharing.md` for existing data.
- **Noise:** the assignee receives every member's reminders on the task: three members who each set "1 hour before" for themselves ring the assignee three times.
- **Offline and sync:** the assignee's devices don't hold other people's reminders (they are in personal scopes), so either the reminders move into the project scope (all of them, which is the privacy problem again) or the server pushes them blind: no in-app reminder, no device-scheduled reminder on the iPhone or Android app, no offline firing, and no snooze the assignee can own.
- **Unassigned tasks** stay unsolved, which is half of #2322.
- **Settings:** none. That is its only strength.

### B. A per-reminder choice: Just me or Everyone

The reminder menu of a shared task offers **Just me** (today) or **Everyone**. An Everyone reminder belongs to the task and reaches its assignee, or every member who can complete it when nobody is assigned. That is #2322's rule.

- **Privacy:** consent is explicit and per reminder. The author chooses to share this reminder; every existing and every Just me reminder stays as private as today. What becomes visible is the shared reminder itself, in a plaintext project, to the people it rings: the same exposure as the due date.
- **Noise:** bounded by the author's choice and by the assignee rule. An assigned task rings one person. Each recipient keeps their own Dismiss and Snooze, their push categories, their channels' events and their away period.
- **Offline and sync:** the shared reminder lives in the project scope, so every member's device holds it and fires it from local data, offline and in the shells. Who receives it derives from synced fields (assignee, membership), so devices converge without a server write when the assignee changes. Each member's snooze and dismiss need a personal place (D3).
- **Settings:** none. One choice, shown only on tasks of a shared project, inside a menu that already exists.

### C. A project-level default reminder for shared tasks

A project setting such as "Remind members 1 hour before" applies to every dated task of the project, for the assignee or every member.

- **Privacy:** fine; it's a project setting, visible to all.
- **Noise:** the highest. Every dated task rings, not the one with "an important due date" from #2322. A project of 40 dated chores rings 40 times a week for everyone, and members need a per-project mute to escape it, which is a second setting.
- **Offline and sync:** firing times are derived per task, so either every device computes them (no snooze or dismiss state to hang on) or reminders are materialised per task, which is B with an automatic author.
- **Settings:** one project setting, who may change it, and probably a per-member mute. The product bar says fewer.
- **Granularity:** none per task. A task that needs a different time needs B anyway.

### Variants of B considered for the data

- **Fan-out copies.** The server writes a personal reminder into each recipient's scope and keeps the copies in step. Rejected: every edit, due move, reassignment and departure rewrites N scopes from the server; a copy on an offline device is stale until the server's rewrite reaches it; deletion chases copies; and an Everyone reminder would be N entities nobody can see as one.
- **Server-only delivery** (no entity on the recipients' devices). Rejected for the reasons in A: no in-app firing, no device-scheduled reminder in the shells, nothing offline.
- **A new entity `task_reminder`** instead of a flag on `reminder`. Rejected: it duplicates kinds, shape checks, firing computation, the panel and the scheduler. Older clients would also have to handle an entity they don't know, whereas an unknown field on a known entity is already tolerated.

## Recommendation: B

B is the only option that answers both issues as written, keeps every personal reminder private, fires offline and on the phones, and adds no setting. A's good idea, the assignee as the person to remind, is B's routing rule. C can come later as "a default shared reminder" on top of B if projects ask for it.

## Decisions

### D1. `reminder.shared`, fixed at creation

An additive field `shared` (`kBool`, default `false`). A reminder whose first batch sets `shared: true` lives in its task's scope, like a project child, so every member of the project syncs it. Any other reminder lives in its author's personal scope, as today.

- It is accepted only on a task in a shared project. Elsewhere the batch's ops for it are refused `invalid`. A shared reminder can't move: tasks don't change scope (`scope_change`).
- `shared` can't change after creation. An op that flips it is refused with `scope_change`, so the device restores the server value. The panel changes Just me to Everyone (or back) by tombstoning the reminder and creating a new one in one batch, and Undo restores both.
- Its id is unique on the server (as for other project children), so a personal reminder id can't be reused for it (`forbidden`).
- **Who writes:** the owner, admins and editors create, change and delete it (`CanWrite` gains `reminder` for those roles in a project scope); a viewer's ops are refused `forbidden` and the server values come back. Viewers can still keep personal reminders on the task.
- **Kinds:** `relative`, `absolute` and `deadline`. `arrive` and `leave` and `urgent: true` are refused `invalid` on a shared reminder (out of scope; see the proposal).
- **Limit:** at most 10 live shared reminders per task, counted apart from each member's personal ones.
- **Firing time:** computed as for a personal reminder. The device (or server path) that changes the task's due date or deadline holds the shared reminders, so it recomputes their `fire_at` in the same batch, as for a personal task. A due change from a writer that left a shared reminder behind (an older client, whose writes to it are refused, see D6) is repaired by the next device of an editor that pulls it: `followSharedDueChanges` recomputes a shared reminder only when its `fire_at` doesn't follow the task's due or deadline, so it writes nothing in the normal case and converges by last-writer-wins otherwise. A date-only task's 09:00 is the writer's local 09:00, as today; members in other time zones see it at the same instant.
- **Delivery fields:** `delivered_at` and `dismissed_at` of a shared reminder are never written (they would be one member's state written over everyone's). Personal state is in D3.

### D2. Recipients

The recipients of a shared reminder's firing are:

- the task's assignee, when it has one;
- otherwise every member whose role is owner, admin or editor.

They are derived when the reminder fires, on the server and on each device, from the synced assignee and the membership. Nothing is written when they change: reassigning, a rotation passing the turn, unassigning on departure, or a role change takes effect for the next check. A device fires a shared reminder only if its account is a recipient. A member who left no longer holds the project and gets nothing.

The panel's row shows the recipient: **Everyone**, the assignee's display name, or **You**. That is one short meta on a row that already exists, not helper text.

### D3. Each member's snooze and dismiss: `reminder_state`

A new personal entity, one per member per firing of a shared reminder:

- **id:** derived from the shared reminder's id and the firing's `fire_at` (for example `<reminder id>@<fire_at>`). Every device of the same member derives the same id, so concurrent writes converge per field. A new firing (due moved, next occurrence, a repeating reminder's next day under `reminders` "Reminders on missed occurrence days") has a new id, so nothing has to be cleared and no field can mix two firings.
- **fields:** `reminder_id` (`kID`), `snoozed_until` (`kInstant`), `delivered_at` and `dismissed_at` (`kNullableNumber`). None is content; all plaintext, as reminder times are today.
- **scope:** the member's personal scope, always, like `project_prefs` keyed by a shared project's id. Nobody else sees who snoozed or dismissed what. Its id isn't unique across accounts (each member has their own).
- **Effective firing time** for a member: `snoozed_until` when set, else the shared `fire_at`. The firing is delivered to the member while `delivered_at` is set, and done while `dismissed_at` is set. Snooze writes `snoozed_until` and clears `delivered_at` and `dismissed_at` in one batch, Dismiss writes `dismissed_at`, exactly the fields a personal reminder's snooze and dismiss write today. So "Dismissed on one device, snoozed on another" resolves the same way: the later edit wins per field.
- **Writes:** Snooze and Dismiss on any device of the member, offline first, queued and converging by per-field last-writer-wins. The server writes `delivered_at` as a server-authored op when it delivers to that member, as it records `delivered_at` on a personal reminder today.
- **Garbage:** a state whose firing is no longer the reminder's current one is inert. Compaction may drop states of tombstoned reminders and firings older than 30 days; dropping them changes nothing visible.

### D4. Delivery

- **In the app:** a device shows a due shared reminder when its account is a recipient, the task is open, and the member's `reminder_state` for that firing is not dismissed (the existing shown-set keeps a push and the card from doubling up on one device). It uses the existing card, with **Snooze** and **Dismiss** writing D3 and Done completing the task. Offline it works from local data.
- **Push and channels:** the scheduler gains a second pass over shared reminders whose effective firing time has come for some recipient. For each recipient it applies that recipient's rules: their subscriptions with the `reminder` category on (#2550), their away period, their channels with `reminder`, their "include task titles", and their encryption. An encrypted account never gets the title, as the scheduler decides for personal reminders today, even though the shared project's title is plaintext. It then records `delivered_at` in that recipient's `reminder_state`. At most once per recipient per effective firing time. The same suppression rules as personal reminders hold: none for a completed or deleted task, or one whose project is in the Trash or archived. Unlike assignment pushes, a shared reminder also reaches the member who created it when they are a recipient, because a reminder is not a notice about someone's change.
- **Shells:** the web app hands the shells the coming shared reminders for which the account is a recipient, with the same fields as personal ones. The id the shell gets is the `reminder_state` id, so a shell's Snooze, Dismiss and Done route back to D3 and to the task. The iPhone relay's content-free wake-ups (ios-push-relay) cover shared reminders as they cover personal ones.
- **The push payload** is the reminder push's payload, unchanged in shape. Its reminder id is the `reminder_state` id; `type` stays `reminder`.
- **Bounded:** shared reminders count toward the scheduler's per-account send budget of each recipient (`reminders` "Bounded push delivery").

### D5. The interface

- **RemindersField:** on a task of a shared project (known from local membership), the menu that adds a reminder starts with a two-option segmented choice **Just me** / **Everyone**, default Just me, keyboard-reachable like the menu's other items. Viewers don't see it. Location and urgent options are hidden while Everyone is chosen.
- **Rows:** a shared reminder's row shows its time as today, followed by ` · Everyone`, ` · Ana` or ` · You`. A viewer sees shared rows read-only.
- **Card and notifications:** unchanged. The card names the task, as today.
- **Six languages:** the new strings are "Just me" and "Everyone". "You" and the assignee's name already exist.

### D6. Compatibility

- The web app ships inside the server binary, so a mixed-version team is mostly a stale tab or a shell holding an older cached app. Such a client receives shared reminders as ordinary reminders with an unknown field. It shows them in the panel and may fire them in-app for a non-recipient until it reloads. It can't write `shared` and doesn't know `reminder_state`, so its Snooze or Dismiss would write `fire_at`, `delivered_at` or `dismissed_at` on the shared reminder itself, for everyone.
- To prevent that, a client that knows shared reminders says so with the sync feature `shared_reminders` (as `invalid_ops` is declared today), and the REST, CalDAV and agent write paths are the server's own. The server refuses, with `forbidden` and the server value handed back, any write to a shared reminder from a sync client without the feature, and `delivered_at` or `dismissed_at` on a shared reminder from anyone. So the older device converges and nobody else is affected. Push and channels use the new server's rules from the first deploy.
- Existing data is unchanged: every stored reminder reads `shared: false`.

## Data model impact

- `reminder.shared` (`kBool`, default `false`), additive. `delivered_at` and `dismissed_at` are never written on a shared reminder, and a sync client without the feature `shared_reminders` can't write it at all (D1, D6).
- New entity `reminder_state` (`reminder_id`, `snoozed_until`, `delivered_at`, `dismissed_at`, `deleted_at`), personal scope only, additive.
- `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; contract fixture and `opSchema.ts` regenerated.
- Export: shared reminders are exported with their project; `reminder_state` rows with the member's personal data.
- No table, route or environment variable.

## Size and memory

No dependency. Server: one more indexed query per scheduler pass, over project scopes, bounded like the personal pass; one membership read per firing. Web: well under 1 KB gzip in the main bundle (the choice, the recipient rule and the state lookup). Image size unchanged.

## Interface budget

- **Chrome rows:** unchanged.
- **Task properties visible by default:** unchanged (reminders are already one property).
- **Sidebar destinations, scroll regions:** unchanged.
- **Shortcuts:** none new. The choice is part of an existing menu and reachable with the arrow keys and Enter.

## Open questions

- **Viewers of an unassigned task.** Default chosen: not recipients, since they can't complete it. #2322 says "all project members"; including viewers is a one-line change of D2.
- **The word for the second choice.** Default chosen: "Everyone", with the row naming the assignee when there is one. Alternatives: "Whoever does it", or "Shared".
- **The author of an Everyone reminder on a task assigned to someone else** doesn't get it. That is #2322's rule. If they want both, they add a Just me reminder too. Should the menu offer "Everyone and me"? Default chosen: no, to keep one choice.
- **REST, CLI, MCP and CalDAV** (out of scope): add `shared` to `POST /api/v1/reminders` and the agent tools in a follow-up, or keep shared reminders an app-only feature?
