# Design

## D1. Data model: keep `assignee_id`, add `co_assignees`

`assignee_id` stays as it is; `co_assignees` (kIDList, default `[]`, at most 19 distinct ids, plaintext like `rotation`) holds the others. The set of people is the union, so concurrent edits of the two fields by last-writer-wins never need repair: a repeat is ignored, and a task whose `assignee_id` was cleared while `co_assignees` kept people is still assigned to them (the client shows the first of the list first). Old clients read and write `assignee_id` only; they never touch `co_assignees`, so they cannot drop the others. A co-assignee on an old client does not see the task in their personal views until they update.

One helper decides "is X assigned" in Go (`internal/sync`) and TypeScript (`web/src/lib/sharing.ts`), pinned by shared vectors; every reader of `assignee_id` that asks about a person moves to it.

## D2. Look: workbench proposal

Stories in `web/src/proposals/multiple-assignees.stories.tsx` (`Proposals/multiple-assignees`):

- **A: Checks.** The existing picker becomes a multiple choice (the Combobox `multiple` mode the label picker uses); Unassigned clears all. Row: today's chip with the first name and "+n". Who line: faces and every name.
- **B: One person, and others.** The picker stays a single choice; an "Also" line under it adds others as chips. Row: "Ben with 1". Who line: "Ben · with You".
- **C: Faces.** Picker as A. Row: only overlapping faces when more than one person (names in the tooltip and for screen readers). Who line: faces and "2 people".

Patterns used: Combobox picker (design-patterns "Pickers"), the row's assignee cell, facet lines. Chosen alternative: **A: Checks** (maintainer, 2026-12-26). The picker is multiple except on a task with a rotation, in the personal scope and in the keyboard's inline picker; the first person picked is the assignee, and removing them makes the next one the assignee.

Interface budget: no new row of chrome, no new task property (the people stay the one Assignee property), no new shortcut.

## D3. Image size and memory

No dependency; one id list per task.
