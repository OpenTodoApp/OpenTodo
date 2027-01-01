# Proposal

## Why

pixari added a task with + on a person's page in People (2026-12-29): it landed in the Inbox with nothing saying whom it was for, so the link looked lost. The link is kept, but only the person's page shows it, and the Person item of the task's menu, ticked. Seeing the person on the task is what makes the link useful. Factory: OT-1539, look chosen in OT-1542 (B · name under the title).

## What Changes

- **The row names the person.** A task linked to people shows the first one's face and name, then "+n", among the row's facts after the assignee: under the title on a wide row, in the metadata run on a narrow one. The assignee's Show on rows switch shows and hides it. The web phone row keeps its one cell (precision-phone D2); the native rows show it as a fact.
- **The open task has a With line.** Each person, face and name, opening their page; a + opens the people picker to link someone else or take a person off, one step of Undo each.
- **The native task sheet** lists them on a With row, as words.
- A person's own page does not name them again on their rows; the person a task waits on stays on the Who line and is not repeated; archived people, people who have died and names the device cannot read are not shown.

Not **BREAKING**: no op field, entity, setting, env var or dependency. The bridge gains no type: a row fact and a sheet row are open lists.

Out of scope: a With line on a task linked to nobody (linking stays in the task's menu), faces on native rows, `&name` in quick add (OT-1540, next).

Roadmap: none; a small evolution of People.

## Capabilities

### Modified Capabilities

- `people`: a new requirement "A task shows its people".

## Impact

- Web: `web/src/lib/persons.ts` (`with`, `peopleWords`), `web/src/app/people/TaskPeople.tsx` (row chip, one read for every row), `web/src/app/task-detail/WithLine.tsx`, `TaskRow.tsx`, `Facets.tsx`, `TaskFacts.tsx`, `App.tsx`, `PersonPage.tsx`, `surfaces/listParts.ts`, `useRowDetails.ts`, `taskSheetView.ts`, `TaskSheetHost.tsx`; strings in every catalog.
- Docs: `docs/people.md`. Changelog fragment.
