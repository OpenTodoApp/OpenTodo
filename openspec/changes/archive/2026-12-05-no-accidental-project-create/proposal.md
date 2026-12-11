# Proposal

## Why

Issue #2409: typing `#to` with a project "ToDo", then pressing ↑ to reach it, highlighted the last entry, "Create project “to”", and Enter made a new project. The list wrapped from the first entry onto Create. Two other paths led there too: narrowing the list (↓ twice, then another letter) left the highlight on Create, and a list holding only Create had it highlighted, so a typo followed by Enter made a project. The quick-add guide says a `#name` that matches no project stays in the title; these paths made one instead.

## What Changes

- The suggestion list never highlights a Create entry on its own: ↑ from the first entry wraps to the last project or label, a new query starts again at the first entry, and a list of only Create has nothing highlighted.
- With nothing highlighted, Enter and Tab are the field's: Enter adds the task with the token in its title.
- Create is still reached with ↓ to the end of the list, or with a pointer.

Out of scope:

- A setting to turn project creation off (asked for in #2409). The accident came from the keyboard, not from creation being on offer; with Create only reached deliberately, a setting would add a switch without a remaining need.
- The `@label` list's Create entry follows the same rule; nothing else changes for labels (a label is still made when the task is saved).
- No change to the parser, the chips, the op log or stored data. No ROADMAP item; a bug fix on the "Token suggestions" requirement.

Interface budget: no new chrome, property or shortcut; the list looks the same, only its highlight moves differently.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: "Token suggestions": the keyboard reaches Create only deliberately.

## Impact

- `web/src/app/TokenSuggest.tsx`; test `web/src/app/tokenSuggestKeys.test.tsx`.
- `docs/quick-add.md`.
- No dependency, no server change, no new environment variable.
