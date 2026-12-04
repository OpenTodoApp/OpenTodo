# Design

## Context

- `useTaskFacts` words every fact once for the desktop facts column (`TaskFacts`) and the phone page (`PhoneTaskPage`). Each fact has a value or `null`, and an `empty` action ("Set a deadline").
- The docked panel (`Facets`) shows set parts and an Add menu. `usePropertyEditing` already keeps "revealed" properties: Add or a list key (`d`, `b`, `e`, `Shift+N`) reveals one with its editor open, and when it closes empty the part leaves and focus goes to `[data-add-property]`.
- `TaskFacts stacked` (the phone's "More properties" card) is never drawn: below 768 px the shell always uses `PhoneTaskPage`.
- `toVersions` merges change sets into versions; the creating one carries a `created_at` change, and `position` rides along with it.

## Decisions

### D1. A row is a fact with a value, or one being edited

`useTaskFacts` adds `shows(f)`: a value, or (not read-only) its editor open, or an optional property revealed by Add or a list key. Both pages filter by it, so a fact is never a row only to say it is unset.

### D2. One Add menu, shared

`AddFactMenu` lists the facts `shows` leaves out, grouped Schedule, Details (Labels last), Project, with the list keys beside the items that have one. It is a `Menu` (`kind="menu"`), so below 640 px it is a sheet. A pick calls `add(id)`: an optional property is revealed (the panel's own path, focus back to Add when closed empty); Do, Time sector and Priority, which are not optional, open their editor, and a small effect returns focus to Add when the editor closes and the row went with it. The phone passes `attachTo`, which adds Choose files… and Add a link…; the desktop page keeps its paperclip under the notes.

Considered: reusing `Facets`' AddMenu. It is tied to the panel's facet parts (Where/When/How/Who, "This Evening" as a run action); the task page groups facts differently. The shared part is the reveal model, which both use.

### D3. No group headings

Every row names its fact in its label column, so "Schedule", "Details", "Labels" and "Project" headings were secondary labels, and "Project" repeated its first row. Groups stay as `data-fact-group` sections set apart by space (the budget still counts four groups of at most six rows). Labels become one labelled row like the others.

### D4. Phone: Add is the last row of the last card

The guide's phone page has one "More properties" row; Add takes that place: a 48 px row with a plus at the end of the last card, its hairline like any row. A task with no fact to show gets a card of Add alone. The chips, the Attach chip and the always-present Do row go.

### D5. History: creation is one line, bookkeeping is hidden

`toVersions` marks a version `created` when it carries `created_at`, skips `position`, `created_at` and `completed_by`, and drops a version left with no change. `VersionItem` draws a created version as avatar plus "Created by *name* · *time*" ("Created by you" for the viewer), with no expander and so no Restore. Later versions keep their Restore this value and Restore this version.

### D6. The budget test counts every row

It filtered out rows in `text-faint` to count only "facts with a value", which is how eleven unset rows passed. It now counts every `[data-fact]`, fails on a quiet `[data-part]`, and expects exactly one `[data-add-property]`. Against the old column it fails with 13 rows.

## Interface budget

- Facts on an empty task: the project and Add (budget 7). A busy task stays within four groups of six rows.
- Chrome rows, scrollers, sidebar destinations and shortcuts: unchanged.

## Data model

None. No op, field or API change; history hides fields on the client only.

## Risks

- A list key that opens an editor on the task page now relies on the reveal to show its row (as in the panel); covered by the `d` scenario and `taskPage.test.tsx`.
- The open change `click-selects-title` also modifies "Task detail panel"; whichever archives second merges the other's sentence.
