## Why

A person in People has only a colour and their initials, and the top of their page is a band in that colour, so a face cannot be recognised at a glance in the list, in Today or in a meeting; the maintainer asked to add and edit a photo and a header picture for each person (Factory OT-1498).

## What Changes

- A person can have a photo of their face and a picture across the top of their page. Both are chosen, changed and removed from two rows at the top of the form that edits the person (the side panel, or the sheet on a phone and for a new person).
- The photo is drawn wherever the person's face is drawn (lists, Today, events, their page); without one, the colour and initials stay.
- The device shrinks a picture before it is stored, as two new content fields of `person` (`photo`, `cover`): personal scope, synced to the user's own devices only, encrypted under end-to-end encryption, in the JSON export and the backup, kept by a merge. AI apps (MCP, assistant) never get them.

Out of scope: photos from imported contacts and phone contacts sync, a photo in the vCard export, cropping inside the app. It advances no ROADMAP.md item: an evolution of People.

## Impact

- Op schema: two additive `person` fields of a new kind `person_picture` (`internal/sync`), generated `internal/e2ee/contentfields.go` and `web/src/generated/opSchema.ts`. Not **BREAKING**.
- `internal/persons/merge.go`, `web/src/lib/peopleMerge.ts` and their shared vectors.
- Web: `web/src/app/people/PersonForm.tsx`, `PersonFace.tsx`, `PersonPage.tsx`, a picture shrinker in `web/src/lib/`.
- No new route, no new dependency, no new environment variable.
