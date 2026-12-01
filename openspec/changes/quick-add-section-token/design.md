# Design

## Context

See `proposal.md` for the motivation and `specs/` for the required behaviour. The current parser (`web/src/lib/nlp`) is a pure function of the line, reference date, languages and project list; the Go port (`internal/quickadd`) is pinned by shared vectors. Quick add already carries a project and labels in one local batch, and `section_id` already exists on tasks and in the REST surface. The section list is not part of the parser context today, and the parser has no notion of the field's current project.

The design keeps the feature inside that existing model: no new entity, route, op field or dependency.

## Goals / Non-Goals

**Goals:**

- Add `/Section` and `/Project/Section` with deterministic, scope-aware resolution.
- Make every quick add and title editor produce the same task for the same line, offline.
- Keep web and Go parsers in exact agreement through the shared vectors.
- Add the list and phone Section controls only where they can do something, without growing the screen chrome.
- Degrade explicitly where a caller has no section data or the server cannot see encrypted names.

**Non-Goals:**

- Creating a section when no project is named.
- Voice vocabulary for “slash” or “section”.
- Teaching the Android notification, Obsidian capture, the CLI, routines or a note’s Make tasks/Make habits section data in this change.
- Changing the section picker, board drag/drop or section lifecycle.
- Any op schema, route or policy change.

## Decisions

### D1. `/` is the token, consumed only when it resolves

A whitespace-separated word starting with `/` is a section candidate. It is removed from the title only when it resolves to a live section. A path or fraction that matches nothing stays text, and a lone `/` has no name, so `Q3 / Q4` stays as typed. This keeps the common case (`/Backlog`) short while not eating `/usr/local`.

Alternatives: `@@`, `!`, or a two-character token. Rejected: the issue asks for `/`, and a longer token is slower to type.

### D2. Scope-aware resolution, with `/Project/Section` for another project

A bare `/Section` resolves against the line's fixed project, else the field's current project, else a unique live section. The matcher only sees sections of the projects the field has (the current workspace), so another workspace's or an unsynced project's section never matches. A bare section never falls back to another project when a project is known. The qualified form is the explicit escape hatch. This avoids the common “typed `/Done` in project A, silently moved to B” surprise.

Alternatives: global-unique-only (fails the common duplicate-name case), explicit-project-always (too slow in Today/Inbox), first-slash-wins across projects (surprising and hard to explain).

### D3. Bare sections resolve after the line is read

`#Project` and a qualified `/Project/Section` fix the project during the scan. Bare `/Section` candidates are collected and resolved after the scan, so `/Backlog #Work` and `#Work /Backlog` behave the same. A qualified/project token that fixes the project first makes a later conflicting placement token stay in the title. A failed token does not fix placement.

Alternative: strict left-to-right for every token. Rejected: it makes the order of `/Section` and `#Project` matter and fails the natural “section then project” phrase.

### D4. One token, two preview chips

Because the token sets both the section and its project, the preview shows a section chip and, when no project chip exists, an implicit project chip sharing the token's span. Dismissing either dismisses the token. This keeps the Project field row and the phone placeholder truthful instead of showing “none” for a task that will have a project.

Alternative: only a section chip. Rejected: the Project row, phone placeholder and accessibility text would contradict the saved task.

### D5. Create section only with a project target

The target is the qualified project, the line's resolved `#project`, or the current view/task project. No target, no create entry. Creation goes through `createSection` and the op log immediately, like “Create project”, and remains if the edit is cancelled.

Alternatives: always offer create (would invent a project or fail in Inbox), create only in a project view (misses `#Work /New` in the Inbox). Rejected.

### D6. Title edits use the existing section-move plan, with guards

A title edit sets `project_id`, `section_id` and the end-of-section position in one batch when the task stays in the same sharing scope. A cross-scope move reuses the existing copy path. Recurring tasks use the series-aware plan so the section carries to open records; a subtask does not parse sections. This preserves the task panel's Section picker semantics.

Alternatives: a plain `section_id` op only (loses end-of-section placement and series carry), or a new move path (duplicates existing logic).

### D7. Placement follows Add new tasks, except explicit moves

A new task from a token follows the account's top/bottom preference within the target section. A title edit is an explicit move and places last. `o` keeps “after the anchor” only when the typed section is the anchor's section; otherwise the typed section wins.

Alternative: always last for token creates. Rejected: it would ignore a synced preference users already know.

### D8. Reusable lists keep reuse and apply a typed section to the reopened item

Reuse behaves as it does today: an add whose title matches a reusable item reopens or points at it instead of creating a duplicate. A typed section is applied to the reopened item, so the section the user asked for is not silently dropped. The aisle match still never moves a reopened item by itself. No `sectionTyped` marker is needed.

Alternative: disable reuse for a typed section. Rejected: it changes reusable-lists more than needed and turns one item into two.

### D9. Path noise is guarded in the explanation, not the grammar

A one-segment `/token` that fails gets a muted chip. A multi-segment token is explained only when its project part resolves; otherwise it stays silent. The grammar is unchanged — a real path that matches a live section is still consumed, and quoting/dismissing keeps it.

Alternative: only explain when a section list is non-empty, or never explain. Rejected: the first still chips paths, the second hides useful typo help.

### D10. Server parity with explicit degradation

The Go parser gets `sections` and an optional `projectId`; the parse route gets an optional `project_id` and returns both ids, dual chips and an additive `unmatched_sections` list. The route loads sections only when the line has `/` and skips ciphertext names, so an encrypted account gets “token stays in the title”, never a false miss. Existing `unmatched` semantics for `#` are preserved.

Alternatives: extend `unmatched` with `/` (would make old clients mislabel sections as projects), or add a second route (unnecessary).

## Data Model Impact

None. `section_id` is an existing additive task field, and sections already exist as entities. No op field is added, renamed or removed. The parser context is UI/parse state, never persisted.

## Offline and Convergence

- Parsing is pure and local; no network or randomness.
- The task, its project, its section and its position are written in one `mutateMany` batch; the task is never visible without its section.
- A section created from the picker is a normal section operation written before the task, through the op log, and queues offline.
- Concurrent section changes resolve by per-field last-writer-wins, as every section move does.
- A deleted section or a section of another project displays as “No section” without another write.
- A title edit of a recurring task carries the section through the existing series plan.

## API Impact

- `POST /api/v1/quick-add/parse`: optional `project_id` request field; `fields.section_id` and `fields.project_id`; `section` and implicit `project` chips; additive `unmatched_sections`. Auth, policy and rate limit are unchanged; no new route.
- `docs/openapi.json` is regenerated from the code and docs; no version bump.

## Size Impact

No dependency is added. The parser additions are small and already loaded with quick add; the section query reuses the existing Dexie table and `lib/sections`. The server keeps no long-lived section cache: the parse route reads the section list only when the line contains `/`. Run `make bundle-budget`; no budget increase is expected. Container image size is unchanged.

## Interface Budget

- No new screen, overlay or chrome row. The Section button joins the existing list tool row, the Section tool joins the existing phone tool row, and the Section row joins the command bar's existing field rows, each only when the line sets a section or the project has sections.
- At most 2 rows of chrome above a list's first item, at most 7 task properties visible by default, at most 6 primary sidebar destinations, at most 3 vertical scroll regions: unchanged.
- No new shortcut. The tool buttons keep the field focused, are keyboard reachable with their field names, and the suggestion list keeps the combobox semantics.
- Check 320/360/640 px wrapping; the phone tool row already wraps, and the list tools hide below 640 px. Regenerate intentional UI baselines if the extra icon changes a screen.

## Risks / Trade-offs

- **A path matches a live section** (`/docs`) → it is consumed; quoting or dismissing the chip keeps it. Documented in the guide.
- **Duplicate section names** → scoped resolution and the qualified form; duplicates inside one project resolve deterministically.
- **Encrypted accounts on a server-side parse** → no section resolution and no false miss chip; the web app with keys still works.
- **Cross-scope title moves** → the existing copy path, which may be two undo steps; same-scope edits are one.
- **Reusable lists** → reuse stays as it is; a typed section moves the reopened item, so the section is not silently lost.
- **`o` insert after a task** → a differing typed section wins and the after-anchor move is skipped; documented.
- **Shared projects** → section suggestions follow the same project visibility as `#project`; task-create permissions are unchanged.
- **Translations** → new strings need every shipped catalog and six server chip words; flag for language maintainers.

## Migration Plan

None. No schema migration, no backfill, no route version change. Existing clients ignore the new request/response fields; old data is unchanged. Rollback is deleting the change folder and reverting the code; no stored state depends on the feature.
