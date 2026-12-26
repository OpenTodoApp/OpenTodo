# Proposal

## Why

Quick add already sets a project with `#name` and labels with `@name`, but it has no way to place a new task in a section (issue #2157). A user who wants a task in “Backlog” has to add it, then move it, or open the full form — exactly the extra steps quick add exists to avoid.

## What Changes

- Recognise a bare `/Section` in every quick-add line. A project is still named with `#Project`, so `#Work /Backlog` scopes the section. Section names match like project names: case, accents, spaces, `-` and `_` ignored; exact first, then a unique prefix.
- Resolve `/Section` in the current project (a project view, a section’s `+` row, the task being edited), or in the line’s own `#Project`; only when no project is known does it fall back to a unique section across the current workspace. It never silently jumps to another project when a project is known.
- A section token sets both `project_id` and `section_id`. The preview shows one section chip reading the section and its project, such as “Backlog · Home”; dismissing it keeps the words as text.
- Typing `/` suggests sections, filtered by name. The current or line project’s sections come first, each section shows its project as secondary text, and picking inserts a token that resolves to exactly that section. No Create section entry is offered in this change.
- Read the same token when editing a task’s title in the task panel, the inline row editor and the phone task page: commit moves the task into the section, at the end of it, with Undo. A recurring task’s section change carries to its open records; a subtask keeps `/Section` as text, because subtasks follow their parent’s section.
- A reusable list keeps its reuse: the reopened item takes the typed section.
- A `/token` that names no section is explained with a chip. A token with another `/` inside it, or a lone `/`, stays silently in the title, so ordinary paths and fractions are not section names.
- Teach the Go parser, the shared vectors and `POST /api/v1/quick-add/parse` the same grammar. The parse route accepts an optional `project_id` hint, returns `section_id` and `project_id`, and adds an additive `unmatched_sections` list. The cheat sheet’s quick-add syntax row names `/`.

No new op field, route, policy, dependency or mandatory environment variable is introduced. `section_id` already exists on tasks.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: the attribute-token grammar, suggestions, unmatched explanations and title editing gain a bare `/Section`; parsing becomes a function of the section list and the current project too.
- `manual-ordering`: a task redirected to a section follows the account’s “Add new tasks” setting within that section, while a title edit places it last like an explicit section move.
- `sections-and-boards`: the ways to move a task into a section gain a typed section token, and a unique section of another project also sets the project.
- `http-api`: the quick-add parse route takes an optional `project_id` hint and answers `section_id`, one section chip and `unmatched_sections`.
- `keyboard-shortcuts`: the cheat sheet’s quick-add syntax row names the `/` suggestions.
- `reusable-lists`: a typed section moves a reopened item into that section; the aisle match still leaves a reopened item where it was.

## Impact

- Web parser and UI: `web/src/lib/nlp/*`, the section suggestions, chips and tints, `QuickAdd`, `TitleField`, the task panel, inline editor, triage, phone task page, the reusable-list reopened item and the `o` insertion guard.
- Server: `internal/quickadd`, the shared vectors, `internal/httpapi/quickadd.go`, the generated OpenAPI description.
- Docs: the quick-add, sections-and-boards, API and client guides; the changelog and the ROADMAP row.
- No data-model change, no op-log schema change, no new dependency, no measurable bundle or runtime size impact.

## Out of Scope

- `/Project/Section` and any path grammar. `#Project /Section` names the project.
- Creating a section from the suggestions; the Section row, button and phone tool; and the command bar’s Section row. Those follow in a later change.
- `ot add --natural`, routines, and a note’s Make tasks/Make habits; they follow in later changes.
- The workspace token (#2120) and the person/assignee token (#2172).
- Spoken “slash”/“section” voice trigger words, and section data in the Android capture notification or the Obsidian plugin; those callers keep `/` as text until they supply sections.
- Changing the section picker, board drag and drop, section lifecycle, or the REST `section_id` contract.
- Section names containing `/`: they remain assignable from the task panel but are not addressable by a token.

## ROADMAP

Adds the **Next** row `quick-add-section-token` (issue #2157): “Type `/Section` in quick add to put a task into a section, with suggestions and title editing; a Section button follows.”

No **BREAKING** change.
