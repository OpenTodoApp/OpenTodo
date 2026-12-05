# Design

## D1. The first link reads as a `url` origin

The row already has one place for "where this task points": the trailing group with the origin chip (task-origin D7, list-alignment D4). A link attachment is shown through the same `OriginChip`, as a `url` origin built from the attachment (`linkOrigin`), so it inherits the quiet style, the 44 px touch target, the icon-only narrow row, the phone row's omission, the stop of row activation and drag, and the http(s)-only rule (`safeUrl`, attachment-client-hardening D3). Only its accessible name differs: "Open link <name>", an existing string. No second icon, chip or row is added.

The first link is the earliest by `created_at` (then id), so it is the one the person added first and does not change when another is added. Links on comments are left out: they belong to the conversation, not the task.

## D2. One live query for every row

Rows read the first link from one shared live query over attachments (`sharedCounts` in `useCommentCounts.ts`), like the attachment counts, never one query per row (large-list-performance). The list's slot decision (`useUnusedSlots`, `listSlotsOff`) takes the same map, so a list whose only row end is a link still keeps its trailing group and the columns line up.

## Data model

None. Attachments are read, never written. Offline: the rows are local, so a link added offline shows at once and converges with the attachment.

## Interface budget

No new chrome row, task property, sidebar destination, scroll region or shortcut. The trailing group already exists and holds at most one item; the link, like the origin, is not one of a Calm row's metadata items (calm-rows D10).

## Size

No dependency; a few hundred bytes in the row's chunk.
