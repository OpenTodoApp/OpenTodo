# Proposal

## Why

Quick add already sets a project with `#name` and labels with `@name`, but it has no way to place a new task in a section (issue #2157). A user who wants a task in “Backlog” has to add it, then move it, or open the full form — exactly the extra steps quick add exists to avoid.

## What Changes

- Recognise a section token in every quick-add line: `/Section` and `/Project/Section`, with project paths allowed (`/Home/Docs/Backlog`). Section names match like project names: case, accents, spaces, `-` and `_` ignored; exact first, then a unique prefix.
- Resolve `/Section` in the current project (a project view, a section’s `+` row, the task being edited), or in the line’s own `#Project`; only when no project is known does it fall back to a unique section across the account. `/Project/Section` names another project explicitly. A bare section never silently jumps to another project when a project is known.
- A section token sets both `project_id` and `section_id`. The preview shows a section chip and, when the token sets a project and the line has no project chip, an implicit project chip sharing the same span; dismissing either keeps the words as text.
- Typing `/` suggests sections, filtered by name and by a typed project qualifier (`/Work/Bac`), with the current project first and project paths as secondary text. Picking inserts a token that resolves to exactly that section.
- Offer **Create section** only when the token names a project (current view or task project, a line `#Project`, or a qualified project). It writes through the section op path, works offline, and is never offered in the Inbox or another project-less view.
- Add a **Section** button beside Priority / Project / Label in the list quick add, a Section tool to the phone add sheet’s tool row, and a Section row in the command bar’s Add mode.
- Read the same token when editing a task’s title in the task panel, the inline row editor and the phone task page: commit moves the task into the section and its project, at the end of the target section, with Undo. A recurring task’s section change carries to its open records; a subtask keeps `/Section` as text, because subtasks follow their parent’s section.
- A line with a section token does not reuse an item of a reusable list; a section’s `+` row without a token still does.
- A failed one-segment section token is explained with a chip. A multi-segment token that names no project stays silently in the title, so ordinary paths such as `/usr/local` are not noisy.
- Teach the Go parser, the shared vectors, `POST /api/v1/quick-add/parse`, `ot add --natural`, the routines Create-tasks path and a note’s Make tasks/Make habits the same grammar. The parse route accepts an optional `project_id` hint, returns `section_id` and `project_id`, and adds an additive `unmatched_sections` list. The cheat sheet’s quick-add syntax row names `/`.

No new op field, route, policy, dependency or mandatory environment variable is introduced. `section_id` already exists on tasks.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: the attribute-token grammar, suggestions, unmatched explanations, title editing, the phone tool row and the list field buttons gain `/Section`; parsing becomes a function of the section list and the current project too; section tokens and their parse-route behaviour are specified.
- `manual-ordering`: a task redirected to a section follows the account’s “Add new tasks” setting within that section, while a title edit places it last like an explicit section move.
- `sections-and-boards`: the ways to move a task into a section gain a typed section token, a project change that names a section keeps it, and the subtask and convergence rules stay as they are.
- `cli-client`: `ot add --natural` reads `/section`, scopes a bare section by `--project`, and refuses a section outside that project or with `--project none`.
- `routines`: a Create tasks line reads `/section`, scoped to the step's project, with the line's project/section still able to move the task.
- `http-api`: the quick-add parse route takes an optional `project_id` hint and answers `section_id`, a section chip, an implicit project chip and `unmatched_sections`.
- `command-palette`: Add mode gains a Section row and its `/` token, and opens the section suggestions.
- `keyboard-shortcuts`: the cheat sheet's quick-add syntax row names the `/` suggestions and the section path form.
- `rich-text-editing`: Make tasks and Make habits read `/section` from a note's check-list lines, scoped to the note's project.

## Impact

- Web parser and UI: `web/src/lib/nlp/*`, the section suggestions, chips and tints, `QuickAdd`, `TitleField`, the list and phone tool rows, the command bar's Section row and cheat-sheet row, the task panel, inline editor, triage, phone task page, reusable-list and `o` insertion guards, and the note editor's Make tasks/Make habits path.
- Server and clients: `internal/quickadd`, the shared vectors, `internal/httpapi/quickadd.go`, `internal/cli`, `internal/rules`, the generated OpenAPI description.
- Docs: the quick-add, sections-and-boards, API, client and CLI guides; the changelog and the ROADMAP row.
- No data-model change, no op-log schema change, no new dependency, no measurable bundle or runtime size impact.

## Out of Scope

- The workspace token (#2120) and the person/assignee token (#2172).
- Creating a section when no project is named, including from the Inbox.
- Spoken “slash”/“section” voice trigger words, and section data in the Android capture notification or the Obsidian plugin; those callers keep `/` as text until they supply sections.
- Changing the section picker, board drag and drop, section lifecycle, or the REST `section_id` contract.
- Section names containing `/`: they remain assignable from the task panel but are not addressable by a token.

## ROADMAP

Adds the **Next** row `quick-add-section-token` (issue #2157): “Type `/Section` or `/Project/Section` in quick add to put a task straight into a section, with suggestions, a Section button, and title editing.”

No **BREAKING** change.
