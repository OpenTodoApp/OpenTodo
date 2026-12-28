# Design

## D1. Who may be the same

`maybeSame` (`web/src/lib/peopleMerge.ts`) and `MaybeSame` (`internal/persons/merge.go`) read the same vectors. Names are compared as words without case, accents, punctuation and order. A shared number needs names that fit, because a family has one landline; an address or number on more than four people says nothing. A surname one letter apart needs the same first name, so Mario and Maria Rossi stay two people. A person this device cannot read whole is neither suggested nor merged.

`distinct_ids` on one of the two remembers that they are different.

## D2. What stays

Nothing of either is lost. Lists are joined without repeats, texts one under the other, the later of two days wins, pinned and hidden from AI apps stay if either was. What has no second place (another name, town or birthday) becomes a line of To remember; another name is the nickname when there was none. When the two together pass a person's limits nothing is merged and the app says so.

Tasks move to the group they were in; one already with the person kept stays where it is. A tie the kept person already has with somebody stays; the tie between the two goes.

## D3. Links to the one who is gone

`merged_ids` on the person kept lists who became part of them. A link in a note, an open tab and `get_person` with the old id lead to the person kept. The notes are not rewritten: some are other people's, and a note edited on another device would conflict. The list is on the kept person, not a pointer on the deleted one, so an export carries it.

## D4. Screens

Drawn in `Proposals/people-merge` (deleted with this change's archive): **A** the two side by side; **B** the one person they become. A is built: to see whether two are one, both must be in view. The name to keep is chosen under them, because a card marked as chosen read as if the other were lost. The maintainer was away and may still choose B.

## D5. Outside the app

The server reads both people, so an encrypted account merges only in the app (409 `encryption_enabled`). An assistant never sees or merges a person hidden from AI apps, and `undo_write` takes its merge back.
