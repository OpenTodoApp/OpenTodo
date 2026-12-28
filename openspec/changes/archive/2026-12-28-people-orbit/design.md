# Design

## D1. Data

Additive fields on `person`, all content: `lives_in` (one line, at most 120 characters), `timezone` (an IANA name or empty) and `details` (at most 30 `{label, value}`, one value like `ways`).

A tie is a new personal entity `person_tie`: `person_id`, `other_id`, `kind` (content, one line of at most 40), `created_at`, `deleted_at`. It reads "`other_id` is the `kind` of `person_id`". It is a row of its own, so that two devices adding ties to one person offline keep both; its id is derived from the pair, so two people have one tie and two devices making it agree. A tie with a missing or deleted person is ignored, and comes back with them.

`kind` is one of the known words (`partner`, `parent`, `child`, `sibling`, `relative`, `friend`, `neighbour`, `colleague`, `manager`, `report`, `introducer`, `introduced`) or a word of the user's. The other side is worked out, not stored: `parent` and `child`, `manager` and `report`, `introducer` and `introduced` turn over; the rest is the same from both sides.

Details have no definitions. A custom field of a project has a type, options and an order because a list sorts and filters by it; a shoe size is only read. The labels already used on other people are suggested, which keeps them the same without a screen to manage them.

## D2. The picture

`web/src/lib/orbit.ts` alone: nothing outside the app draws it.

- A person's ring is their rhythm (`everyOf`): up to two weeks, up to 45 days, up to four months, longer.
- They stand on the ring until their rhythm has passed, then go out from it until twice their rhythm, and stop. Nobody is late, only far.
- People are spread by circle, then name, so the same people are always in the same places. Faces shrink on a full ring; when they would be under half their size, the nearest stay and the list has the rest.
- Every face is a link with its name; the list says the same in words. Nothing moves with reduced motion.

## D3. Places

Two people are in the same place when the text is the same but for case and accents. The time is worked out on the device. The list is not a map (see the proposal).

## D4. Privacy

Ties follow the people: not for `read` and `agent` tokens, in the export of a full token or session. A tie with a person hidden from AI apps is in no answer of the tools, from either side.

## D5. Screens

Drawn in `Proposals/people-orbit`.

- Orbit, three drawings: **A** rings with you in the middle and the furthest beside, as in the standalone app; **B** lanes, one line per rhythm from "today" to "long ago"; **C** half rings over the list of everyone.
- **D** a person's Details with Lives in, Ties and the user's own lines.
- **E** People by place.

Orbit and Places join Everyone and Circles in the switch of People. The code loads after the first paint.
