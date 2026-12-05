# Design

## Context

Issue #2453 asks for dated tasks to stay in the Inbox. The Inbox membership rule (`project-organization` "Inbox is the default container") says a scheduled task is not an Inbox task, and the owner removed the last attempt to show planned tasks inside the Inbox (`inbox-only-inbox`, 2026-10-31). This change therefore changes the moment of scheduling, not the rule.

## Decisions

### D1. No "keep dated tasks in the Inbox" setting (owner question)

The reporter asks for it "at least as an option". Not proposed here:

- The rule is one definition shared by the web app, the Inbox counts, Process, the weekly review, the Daily check, the CLI, the REST and MCP tools and the assistant, pinned by shared test vectors between Go and TypeScript. A per-account option would have to reach every one of them: an account preference the server reads, and two Inbox definitions to test everywhere.
- Two devices or clients of one account could disagree about which tasks are in the Inbox while the preference syncs.
- `inbox-only-inbox` removed dated tasks from the Inbox list because they made "Inbox zero" confusing; an option brings that state back for the people who turn it on.

If the owner wants the option anyway, it is a separate change to `project-organization` with its own design. This change does not block it.

### D2. Held rows, as a board's held card

A row scheduled while the Inbox is on screen stays in place until the user leaves the Inbox. `custom-views` already does this for a board card that no longer matches its column's filter (held until the user leaves the board or the task changes again). The same rule here keeps one pattern in the app.

- Held means: this device scheduled the task while this Inbox visit was shown. Leaving the route, a reload, or a synced change to the task from another device ends the hold.
- The row is dimmed, with a chip naming where it went in the user's date words ("Friday", "Today", "Someday", "Starts 12 Dec").
- Held rows are not Inbox tasks: the sidebar and tab bar counts, the header's "N to sort", Process and its queue ignore them. The Inbox zero state is not shown while held rows are listed, so rows never sit below the illustration; it appears once none remain.
- Undo of the scheduling makes it an Inbox task again; the hold ends and it is an ordinary row.
- `j`/`k` still reach held rows, so the user can select one and add a project. Moving a held task to a project ends the hold (the task leaves with the usual "Moved to" toast).

Alternative rejected: holding until the next Inbox visit. It would show tasks that are not in the Inbox on a fresh visit, the confusion `inbox-only-inbox` removed.

### D3. The toast names the destination

Scheduling from the Inbox shows "Moved to Friday" (Today, Upcoming, Someday; "Moved to Upcoming, starts 12 Dec" for a start date), with Open and Undo, using the same mapping as quick add's `addedWhere`. Bulk: "{n} tasks moved to Friday", or "{n} tasks scheduled" when they went to different days. Elsewhere the toast stays as it is ("Date changed").

## Data model impact

None. Holds are device interface state in memory, never synced and never written. Every scheduling write is the op it is today.

## Offline and convergence

Scheduling is a local op as today and converges by last-writer-wins per field. Holds are per device and per visit, so devices never need to agree on them; a synced change to a held task ends its hold, so the device shows what the converged fields say.

## Size impact

No dependency. A few strings per catalogue; a small set in the list model.

## Interface budget

No chrome above the list (0 rows added), no new task property shown by default (the destination chip stands in for the date chip on a held row), no new sidebar destination, no new scroll region, no new shortcut.
