# Design

## Context

See proposal.md for why. Today the four project-wide activity lists label an entry with the live task row's title first (`titles.get(e.taskId) || e.taskTitle || t('a task')`), and the server's `labelEvents` (`internal/httpapi/comments.go`, used by all four activity routes) fills `taskTitle` from the current task row. The title history is in the op log: `activity.Derive` (Go) and `deriveActivity` (TypeScript) already emit each rename as a `title` change with its new value, and on a device the local activity record (`db.activity`, indexed by `entityId`) keeps each op with its known old value (`from`, `undefined` for an op that lost last-writer-wins).

Events are derived, never stored. The feed's `FeedReader` reads each entity's own operations, newest entity first, and stops as soon as a page is certain (`server-query-costs`), so the operations behind a comment or time entry event do not include its task's title operations.

## Goals / Non-Goals

**Goals:**
- One rule, in Go and TypeScript, pinned by the shared fixture, that gives an event its task's title at the time.
- The server returns it on all four routes without changing which events, pages or cursors it returns, or what any existing field means.
- The device works it out offline from what it holds, for local events and for older pages from a server that does not send it.

**Non-Goals:**
- Storing a title with each event, or any new op, field or table.
- Changing the task's own Activity tab, task lists, search, notifications, Version history or MCP `list_activity`.

## Decisions

**D1. A new response field, `taskTitleThen`; `taskTitle` is unchanged.** [docs/stability.md](../../../docs/stability.md) allows new response fields in 1.x but not a change in what a field means, and API clients may rely on `taskTitle` being the current title. The field is omitted when the title is unknown and never filled with the current title, so a client can tell "unknown" from "the same as now".

**D2. The rule.** For one event and its task's title operations, sorted by (ts, device):
1. a task event that changed the title gives that change's new value;
2. else the value of the last title op at or before the event's `ts`;
3. else the known old value (`from`) of the first title op after the event;
4. else unknown.

Rule 1 comes first because an event folds one actor's ops within `Window` (5 s) and takes the first op's `ts`, so a rename in the same event can be later than the event's `ts`. An empty string is unknown. Rule 3 covers a device whose older entries were trimmed (`LOCAL_RETENTION`, long pulls); the server reads the whole log and has no `from` for an op, so on the server rule 3 never applies. Reference:

```ts
const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : undefined)
export function titleThen(ev: ActivityEvent, ops: TitleOp[]): string | undefined {
  if (ev.entity === 'task') {
    const own = ev.changes.find((c) => c.field === 'title')
    if (own) return text(own.to)
  }
  let before: TitleOp | undefined
  for (const op of ops) {
    if (op.ts > ev.ts) return before ? text(before.value) : text(op.from)
    before = op
  }
  return before && text(before.value)
}
```

**D3. Computed after a page of events is chosen, not inside `Derive`.** The page, its ids, grouping and cursors come out exactly as today; then the server reads the title ops of the page's distinct task ids in one batched query per scope (the existing `readOps` with 400-id chunks) and applies the rule. Putting it in `Derive` would need every task's title ops for any comment or time entry event, which breaks `FeedReader`'s read-what-you-need paging and the fixture's exact event match. First-page cost grows by one query per scope per page, bounded by the page size, not by history.

**D4. Scopes.** The title read follows `ActivityOps`: `loadAccess`, then only the scopes the caller can read, and the same reach check `Get` applies to a token. Ops are never queried by task id alone, so a task moved from Alice's personal project into a shared one never gives Bob a title from her personal scope.

**D5. The device reads title entries by `entityId`.** A helper attaches `taskTitleThen` to events in the hooks the four views use, reading `db.activity` through the `entityId` index (not by project, because a task may have been renamed before it moved) and sorting by (ts, device). It lives in `web/src/lib/activityTitles.ts`, imported only by the four (lazy) views through `useTitlesThen` over their merged local and server list, so the first load does not carry it. It stays out of `projectActivity` and `feedEvents`, which unread counts also use and which need no titles. A server event that already has `taskTitleThen` keeps it; one without it gets the device's value when the device has one.

**D6. Encrypted accounts.** `decryptActivityPage` decrypts `taskTitleThen` the way it decrypts `taskTitle`; local title entries are decrypted the same way the views already decrypt titles. A value that cannot be decrypted is treated as unknown, so the view falls back.

**D7. The views put the new value first:** `e.taskTitleThen || titles.get(e.taskId) || e.taskTitle || t('a task')`. Links still open by id; the wording is unchanged, so there are no new strings.

Rejected:
- **Save a title copy with each event.** Events are derived and never stored; a copy would duplicate data, need a migration and would not correct existing entries.
- **Fix only the web views, with no server field.** Older pages come from the server, and the device may not hold those title operations.
- **Change `taskTitle` to the title at the time.** Changes what an existing field means (D1).

## Data model and size

- Data model: none. No op field, entity, table, index or migration; `taskTitleThen` is a derived response field.
- Size: no dependency. A few dozen lines of Go and TypeScript; the web code joins modules the activity views already load, so the first-load gzip budget is not expected to move (checked by `make bundle-budget`).
- Runtime: one extra batched read per scope per activity page on the server; one indexed read per shown task on the device.

## Interface budget

No layout change: the four lists show the same rows with a different task name in them. Chrome above the first item, visible task properties, sidebar destinations, scroll regions and shortcuts are unchanged ([interface guide](../../../docs/interface-guide.md)). No new screen or pattern, so no proposal stories.

## Risks / Trade-offs

- [A trimmed device shows the current title for old local entries] → Rule 3 recovers most of them; older pages come from the server with `taskTitleThen`.
- [Clock skew orders a rename oddly] → The rule uses the same (ts, device) order as last-writer-wins, so it agrees with the title the task ended up with.
- [A page with many tasks adds a query] → Batched per scope in 400-id chunks; `feed_cost_test.go` keeps first-page cost independent of history.

## Open Questions

For the maintainer, before implementation:

1. Should this cover all project-wide activity lists or only Updates? Recommended: all of them (Updates, project Activity, workspace Activity and the assistant's activity block), because they share the bug. The specs are written for all four.
2. Is `taskTitleThen` an acceptable field name?
3. The MCP tool `list_activity` also labels events with the current title. Recommended: leave it for a follow-up.
