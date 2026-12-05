# Proposal

## Why

GitHub issues [#2322](https://github.com/OpenTodoApp/OpenTodo/issues/2322) "Set Reminder for shared Tasks" and [#2407](https://github.com/OpenTodoApp/OpenTodo/issues/2407) "shared tasks with missing reminder" (the same request, filed as a bug from an Android phone). Context: [#2265](https://github.com/OpenTodoApp/OpenTodo/issues/2265), where a partner who shares a household with the reporter is "on the verge of not using the app" because what matters to them doesn't reach their phone from OpenTodo itself.

Reminders are personal by design (`reminders`, `project-sharing` "An entity id names one entity on the server", `mcp-server`: "Reminders are personal"). A reminder lives in its creator's personal scope, even on a task in a shared project, and nobody else ever sees or receives it. That rule protects something real: a reminder says when a person wants to be nudged, which is their own business. But it leaves no way to say the thing people sharing a project mean: "remind whoever does this". Today each member has to add their own reminder to every shared task, and in practice the person who sets the due date is the only one reminded.

#2322 asks for exactly this rule: in a shared project, a reminder reaches every member, unless the task is assigned, and then only the assignee.

## What Changes

- **A reminder on a task of a shared project can be for everyone.** The reminder menu of such a task gains one choice, **Just me** (the default, today's reminder) or **Everyone**. Nothing else in the menu changes: the same kinds (at the due time, before it, before the deadline, at a set moment), the same limits.
- **A shared reminder follows the task, not its author.** It belongs to the task, every member sees it in the task's Reminders list, and editors, admins and the owner can change or remove it, as they can the due date. Its row names whom it reaches: **Everyone**, or the assignee's name (**You** for the viewer's own).
- **It reaches whoever does the task.** When the task is assigned, only the assignee is reminded. When it isn't, every member who can complete it (owner, admins, editors) is. Reassigning, rotating turns (`task-assignment` "Rotating assignee on recurring tasks") and members leaving change the recipients with no further write, so "Bins, 1 hour before" reminds whoever's turn it is.
- **Snooze and dismiss stay personal.** A member's Snooze or Dismiss applies to their own copy of that firing on all their devices, never to anyone else's. Done completes the task, which ends the reminder for everyone, as completing ends every reminder today.
- **Delivered like any reminder, under each recipient's own settings.** In the app (offline too), by push in the `reminder` category of [#2550](https://github.com/OpenTodoApp/OpenTodo/pull/2550) "Push categories per device", through delivery channels with `reminder`, and by the Android and iPhone apps' device-scheduled reminders. Each recipient's away period, "include task titles" and encryption rule apply to what they receive. No new category, no new setting.
- **Personal reminders don't change.** Every existing reminder stays personal and invisible to others. Default reminders (`reminders` "Default reminder when a task gets a due date") stay personal.

Not **BREAKING**: one additive reminder field (`shared`, default `false`) and one additive personal entity for each member's snooze and dismiss of a shared firing (design D3). No new route, no new environment variable, no new setting.

## Out of scope

- **A project-wide default reminder** (option C in the design). It can be added later on top of shared reminders.
- **Shared reminders through the REST reminder routes, the CLI, the MCP and agent reminder tools, CalDAV alarms and the importer.** They keep creating and changing personal reminders; a shared reminder is not theirs to change. A follow-up can add a `shared` flag to them once the app's behaviour has settled.
- **Location reminders** (`arrive`, `leave`) and **urgent** reminders stay personal: a place and how loudly to be alarmed are each person's choice.
- **Choosing individual recipients** ("remind Ana and Ben"). Everyone or the assignee covers both issues; picking people is a heavier control nobody has asked for.
- **Mentions as push** (#2265 itself) are #2550's `mentioned` category.
- **Viewers as recipients** of an unassigned task's shared reminder (open question in the design).

ROADMAP.md: none (an improvement from issues).

## Capabilities

### Modified Capabilities

- `reminders`: shared reminders on tasks of a shared project, who they reach, each member's own snooze and dismiss, and push delivery to recipients.
- `project-sharing`: reminders stay per account except shared reminders, which live with their task.

## Impact

- **Op schema:** `reminder.shared` (bool, default `false`); new personal entity `reminder_state` (design D3). Regenerated op schema and contract fixture.
- **Server:** `internal/sync` scope resolution (a shared reminder lives in its task's scope; `shared` can't change after creation; editors and up write it), `reminder_check.go` (kinds allowed for shared reminders, a limit of 10 per task), the reminder scheduler in `internal/push` (a second pass over shared reminders, recipients, `reminder_state`), the delivery channels' reminder hand-off, the iPhone relay's reminder wake-ups.
- **Web:** `web/src/lib/reminders.ts` (recipients, effective firing time, snooze and dismiss through `reminder_state`, shared reminders recomputed by the device that changes the due date), `web/src/app/RemindersField.tsx` (the choice and the recipient on the row), `web/src/app/ReminderToasts.tsx`, the service worker and the shells' list of coming reminders.
- **Docs:** `docs/task-reminders.md`, `docs/sharing.md` ("Labels and reminders stay personal"), `docs/recurring-and-reminders.md`, `docs/roles-and-assignments.md`, `docs/reminders.md`.
- No dependency.
