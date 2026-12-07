## Why

In a shared project the assignment is usually part of the capture: "bins tomorrow, Vanessa's turn" is one thought. Quick add reads the date, project, labels, priority and estimate from one line but not the assignee, so today the task is added unassigned and assigned afterwards (the task panel's **Assignee**, or <kbd>Shift</kbd>+<kbd>A</kbd>). On a phone that is several taps after the fact, and until then the task is missing from the person's **Assigned to me** and they get no notification. Issue [#2172](https://github.com/OpenTodoApp/OpenTodo/issues/2172).

## What Changes

- A new quick-add token `&name` assigns the task to a member of the shared project it lands in: the line's `#project`, else the project the field adds to. `&` is still free: `#`, `@`, `p`, `+` and `~` are tokens, `/` is proposed for sections (#2222, #2157) and `!`/`%` for workspaces (#2120); `@` stays labels.
- A name resolves among that project's members only, by first name, whole name or the part of the email before `@`, ignoring case and accents: an exact name first, then a unique prefix. The first `&name` that names someone counts.
- Anywhere nobody else can be assigned (the Inbox, a view without a project, a project that is not shared) `&name` stays in the title, silently. In a shared project a name that fits nobody, or several people, stays in the title and a grey chip says so, without naming anyone.
- A chip with the member's name previews it; × or Backspace keeps the text, as for every token. Typing `&` lists the project's members, narrowed as you type; the command bar's Add mode shows an **Assignee** row once the line sets one.
- Every quick add gets it: the list's line, a section's add row, the phone's add sheet, the command bar's Add mode and each line of a multi-line paste. `ot add --natural` reads it too, among the members of the line's `#project` or of `--project`.
- The web and Go parsers stay in step through new shared vectors; the parse context gains the field's project and the members it may assign (both optional, so every existing caller is unchanged).

## Out of scope

- Grouping by assignee and filtering by person outside saved views (the second half of #2172): separate changes.
- A title edit in the task panel does not read `&name` (it has **Assignee** right there); routines, the capture screen's prefill from other apps, the Obsidian plugin, the Android quick-add notification and `POST /api/v1/quick-add/parse` load no members, so `&name` stays text there.
- No `&me` keyword: you type your own name like anyone else's.
- An assignee button in the phone's tool row and an always-visible **Assignee** row in the command bar (they would show in every personal list where they can do nothing).

## Capabilities

### New Capabilities

### Modified Capabilities
- `natural-language-capture`: the `&name` assignee token, its suggestions, chip and miss chip.
- `cli-client`: `ot add --natural` reads `&name`.

## Impact

- `internal/quickadd` (`assignee.go`, `parse.go`), `web/src/lib/nlp` (`attributes.ts`, `parse.ts`, `suggest.ts`, `quickadd.ts`), the shared vectors.
- `web/src/app` quick add (`QuickAdd.tsx`, `TokenSuggest.tsx`, `ParseChips.tsx`, `quickadd/fields.ts`) and the screens that pass the field's project.
- `internal/cli` (`ot add --natural`).
- No op field, route, policy or dependency. Assigning writes the existing `assignee_id` in the task's creating batch; the server re-checks membership as for any assignment.
- `ROADMAP.md`: a row under 0.20 next to `quick-add-links`.
