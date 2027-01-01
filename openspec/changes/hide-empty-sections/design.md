# Design

## Context

A project's List draws one group per section (`listGroups`), an empty one included: its header, its add button and its menu. A section holding only completed tasks already folds into "n completed · Show", and an empty "No section" is never drawn. The display options of a project live in the person's `project_prefs` row, one op field per option (`completed`, `completed_in_place`, …).

## Decisions

### D1. One option on the personal prefs

`project_prefs.empty_sections`: `"hidden"` hides; `""`, `"shown"` or any other value reads as Show and is never rewritten. Written with `setListDisplay` as one op, so it works offline, converges per field (last writer wins) and stays personal on a shared project, like Completed tasks. The Display options panel offers it as a select (Show, Hide) after Completed tasks, only on a project's List grouped by Section (a reusable list included), never on the board.

### D2. What is empty

A section is empty when it is not archived, has no open task (`count` 0, which also covers a collapsed section with tasks), no Later group of its own, no row (completed tasks kept in place are rows), and no completed task folded under its header. "No section" is already left out when empty. Nothing else is hidden.

### D3. Hidden in the model, drawn by each surface

`hideEmptySections(groups, …)` in `lib/listGroups.ts` marks each empty section `hiddenEmpty` and adds one group `empty-sections` after the last section, with the heading "n empty sections" and a fold kept on this device under `project:<id>:empty-sections:open` (like Archived sections). Open, nothing is marked and the line stays to fold them away. The list model applies it, so the web list and the native lists read the same groups:

- The web list leaves out marked groups, draws the line as "👁 n empty sections · Show/Hide", and draws every marked group while a task is dragged, as a drop target.
- The native list leaves out marked groups and draws the line as a folded heading without a count; opening it is the line's Show. Native drags are not reported to the web layer, so they do not show the hidden sections by themselves.

### D4. A section added during the visit stays

The model remembers when the person opened the project's list; a section created since then (`created_at` at or after it) is never hidden, so a new section does not vanish as it is made. Opened again, it follows the rule.

## Proposal

Workbench: `Proposals/hide-empty-sections` (`web/src/proposals/hide-empty-sections.stories.tsx`), with A "One line at the end", B "Names at the end", C "Thin line in their place" and the Display options row. pixari chose **A · One line at the end** in Factory (OT-1488). It reuses the "n completed · Show" reveal of a section header (design-patterns "Group headers") and the Display options panel; no new pattern. The proposal file is deleted when the change is archived.

## Interface budget

No chrome above the list's first item, no new task property, no sidebar destination, no scroll region and no shortcut. The line replaces the empty headers it hides, so the list gets shorter.

## Data model

One additive field on `project_prefs`; no migration. No dependency, no effect on image size or memory.
