# The days you were in touch

## Why

A person's page keeps only the last day in touch, so what was said and when is lost with the next call. The maintainer chose a history of short lines, and an offer to note a meeting once it is over, on 2026-12-29 after a comparison with other apps that keep people. Photos and a diary stay out.

## What Changes

- A person's page lists the days in touch, each with how it was and a line on what about, both optional.
- After a meeting with somebody in People, Today asks whether they met, and writes a line only on a yes.
- Merging two people gives the one kept both histories.
- The same in the API, `ot people heard` and `ot people show`, and for AI apps the user lets see their people.

## Impact

- Spec: `people`. A new personal entity, `person_touch`, with `how` and `what` encrypted; `person.heard_on` stays and follows the newest line, so older apps go on working.
