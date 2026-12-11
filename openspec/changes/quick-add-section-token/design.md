# Design

## Context

See `proposal.md` for the motivation and `specs/` for the required behaviour. The current parser (`web/src/lib/nlp`) is a pure function of the line, reference date, languages and project list; the Go port (`internal/quickadd`) is pinned by shared vectors. Quick add already carries a project and labels in one local batch, and `section_id` already exists on tasks and in the REST surface. The section list is not part of the parser context today, and the parser has no notion of the field's current project.

The design keeps the first version inside that existing model: no new entity, route, op field, dependency or chrome.

## Goals / Non-Goals

**Goals:**

- Add a bare `/Section` with deterministic, scope-aware resolution and `#Project` scoping.
- Make every quick add and title editor produce the same task for the same line, offline.
- Keep web and Go parsers in exact agreement through the shared vectors.
- Show one section chip that names the section and its project.
- Degrade explicitly where a caller has no section data or the server cannot see encrypted names.

**Non-Goals:**

- `/Project/Section`, path grammar and path-noise rules.
- Creating a section from the suggestions.
- The Section row, list button and phone tool; those follow later.
- `ot add --natural`, routines, and a note’s Make tasks/Make habits; those follow later.
- Voice vocabulary for “slash” or “section”.
- Teaching the Android notification or Obsidian capture section data in this change.
- Changing the section picker, board drag/drop or section lifecycle.
- Any op schema, route or policy change.

## Decisions

### D1. `/` is the token, consumed only when it resolves

A whitespace-separated word starting with `/` is a section candidate. It is removed from the title only when it resolves to a live section. A token with another `/` inside it, and a lone `/`, stay text, so `/usr/local` and `Q3 / Q4` are not section names. This keeps the common case (`/Backlog`) short.

Alternatives: `@@`, `!`, or a two-character token. Rejected: the issue asks for `/`, and a longer token is slower to type.

### D2. Scope-aware resolution, with `#Project` for another project

A `/Section` resolves against the line's fixed project, else the field's current project, else a unique live section. The matcher only sees sections of the projects the field has (the current workspace), so another workspace's or an unsynced project's section never matches. A section never falls back to another project when a project is known. `#Work /Backlog` is the explicit escape hatch, and gives the same task as `/Work/Backlog` would. This avoids the common “typed `/Done` in project A, silently moved to B” surprise.

Alternatives: a qualified `/Project/Section` form (more grammar to learn and maintain), global-unique-only (fails the common duplicate-name case), first-slash-wins across projects (surprising and hard to explain).

### D3. Sections resolve after the line is read

`#Project` fixes the project during the scan. Section candidates are collected and resolved after the scan, so `/Backlog #Work` and `#Work /Backlog` behave the same. A project token that fixes the project first makes a later conflicting project token stay in the title. A failed section does not fix placement.

Alternative: strict left-to-right. Rejected: it makes the order of `/Section` and `#Project` matter and fails the natural “section then project” phrase.

### D4. One chip names the section and its project

The preview shows one section chip reading the section's name and its project's name, such as “Backlog · Home”. Dismissing it keeps the token as text, and the section tint colours the token. There is no implicit second project chip; the token still sets the project in the saved task.

Alternative: a section chip plus a project chip sharing a span. Rejected for this version: two chips for one token is more UI and more dismissal states than the first version needs.

### D5. No Create section or new chrome in this version

Typing `/` lists existing sections only. The Section row, list button, phone tool, and Create section follow in a later change, with `/` suggestions as the entry point here.

Alternatives: ship Create section and the three controls now. Rejected: they enlarge the first change without changing the grammar, and the reviewer asked for a smaller first version.

### D6. Title edits use the existing section-move plan, with guards

A title edit sets `project_id`, `section_id` and the end-of-section position in one batch when the task stays in the same sharing scope. A cross-scope move reuses the existing copy path. Recurring tasks use the series-aware plan so the section carries to open records; a subtask does not parse sections. This preserves the task panel's Section picker semantics.

Alternatives: a plain `section_id` op only (loses end-of-section placement and series carry), or a new move path (duplicates existing logic).

### D7. Placement follows Add new tasks, except explicit moves

A new task from a token follows the account's top/bottom preference within the target section. A title edit is an explicit move and places last. `o` keeps “after the anchor” only when the typed section is the anchor's section; otherwise the typed section wins.

Alternative: always last for token creates. Rejected: it would ignore a synced preference users already know.

### D8. Reusable lists keep reuse and apply a typed section to the reopened item

Reuse behaves as it does today: an add whose title matches a reusable item reopens or points at it instead of creating a duplicate. A typed section is applied to the reopened item, so the section the user asked for is not silently dropped. The aisle match still never moves a reopened item by itself. No `sectionTyped` marker is needed.

Alternative: disable reuse for a typed section. Rejected: it changes reusable-lists more than needed and turns one item into two.

### D9. Unmatched sections are explained; paths are not

A `/token` that fails gets a muted chip saying no section matches, or how many do. A token with another `/` inside it, and a lone `/`, stay silently in the title, so ordinary paths are not explained. Quoting or dismissing keeps the text.

Alternative: explain every `/` token. Rejected: `/usr/local/bin` would become noisy.

### D10. Server parity with explicit degradation

The Go parser gets `sections` and an optional `projectId`; the parse route gets an optional `project_id` and returns both ids, one section chip and an additive `unmatched_sections` list. The route loads sections only when the line has `/` and skips ciphertext names, so an encrypted account gets “token stays in the title”, never a false miss. Existing `unmatched` semantics for `#` are preserved.

Alternatives: extend `unmatched` with `/` (would make old clients mislabel sections as projects), or add a second route (unnecessary).

## Data Model Impact

None. `section_id` is an existing additive task field, and sections already exist as entities. No op field is added, renamed or removed. The parser context is UI/parse state, never persisted.

## Offline and Convergence

- Parsing is pure and local; no network or randomness.
- The task, its project, its section and its position are written in one `mutateMany` batch; the task is never visible without its section.
- Concurrent section changes resolve by per-field last-writer-wins, as every section move does.
- A deleted section or a section of another project displays as “No section” without another write.
- A title edit of a recurring task carries the section through the existing series plan.

## API Impact

- `POST /api/v1/quick-add/parse`: optional `project_id` request field; `fields.section_id` and `fields.project_id`; one `section` chip; additive `unmatched_sections`. Auth, policy and rate limit are unchanged; no new route.
- `docs/openapi.json` is regenerated from the code and docs; no version bump.

## Size Impact

No dependency is added. The parser additions are small and already loaded with quick add; the section query reuses the existing Dexie table and `lib/sections`. The server keeps no long-lived section cache: the parse route reads the section list only when the line contains `/`. Run `make bundle-budget`; no budget increase is expected. Container image size is unchanged.

## Interface Budget

- No new screen, overlay, chrome row or tool button in this version.
- At most 2 rows of chrome above a list's first item, at most 7 task properties visible by default, at most 6 primary sidebar destinations, at most 3 vertical scroll regions: unchanged.
- No new shortcut. The section chip keeps the same dismissal and combobox semantics as the other chips.
- Regenerate intentional UI baselines only where a section chip appears in an existing story.

## Risks / Trade-offs

- **A `/section` word that is actually a path or fraction** (`/usr/local`, `1/2`) → it stays text; only a bare name resolves.
- **Duplicate section names** → scoped resolution and `#Project`; duplicates inside one project resolve deterministically. A bare name with no project and duplicates stays text.
- **Encrypted accounts on a server-side parse** → no section resolution and no false miss chip; the web app with keys still works.
- **Cross-scope title moves** → the existing copy path, which may be two undo steps; same-scope edits are one.
- **Reusable lists** → reuse stays as it is; a typed section moves the reopened item, so the section is not silently lost.
- **`o` insert after a task** → a differing typed section wins and the after-anchor move is skipped; documented.
- **Shared projects** → section suggestions follow the same project visibility as `#project`; task-create permissions are unchanged.
- **Translations** → the one section chip string needs every shipped catalog and six server chip words; flag for language maintainers.

## Migration Plan

None. No schema migration, no backfill, no route version change. Existing clients ignore the new request/response fields; old data is unchanged. Rollback is deleting the change folder and reverting the code; no stored state depends on the feature.
