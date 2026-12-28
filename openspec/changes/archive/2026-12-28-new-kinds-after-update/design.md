# Design

## D1. Remember what was skipped, in the device's `meta` table

`unknownKinds` is `{ kind: cursor }`: the cursor before the first page that held an operation of that kind. It is written before the cursor moves, so an exchange that stops between the two pulls the page again. A page that carries a joined project's history (`backfillSeq`) records 0, because those operations lie anywhere before the cursor.

## D2. Pull again from the oldest of them

At the start of an exchange, kinds the build now knows leave the record and the cursor goes back to the lowest of their values, in one transaction. Applying an operation twice changes nothing (last writer wins, documents merge), which a restore's re-seed already relies on.

## D3. No record means one pull from the start

A device with a cursor and no record ran a build that kept none. Pulling only for people who use a new feature would need a rule per feature, and would leave earlier gaps (goals, resurface) unrepaired. The local copy stays on screen meanwhile: the first copy's skeleton shows only on a device without tasks.

## Alternatives

- A Dexie upgrade that sets the cursor to 0 in each release that adds a kind: every device pays for it, also when nothing was skipped, and somebody has to remember it.
- Keeping the skipped operations: an old build would store content it cannot read, encrypt or clear.
