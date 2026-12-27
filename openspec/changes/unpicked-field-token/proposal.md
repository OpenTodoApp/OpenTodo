# Proposal

## Why

A field button in quick add (Project, Priority, Label beside a list's field, a row of the command bar's Add mode, a tool on the phone's sheet) writes its token (`#`, `p`, `@`, `+`, `~`, `&`) into the line before anything is chosen. When the user then picks nothing, the bare token stays in the line and, saved, in the title (`Buy primer #`). The line should only change when something is actually chosen.

## What Changes

- **A token started for you is taken back when nothing is picked.** While the line still ends with exactly the bare token a field control started, Escape, leaving the field, another field control or adding the task removes it, so the line reads as before the click. Escape then keeps the field and its dialog open.
- Once anything is typed or picked after it, the token is the user's and stays; a bare token typed by hand stays too.

Out of scope: tokens typed by hand, the date and reminder pickers (they write only when a day or a preset is chosen).

Roadmap: none; a fix to the shipped field buttons (`add-task-button`, `palette-quick-add`, the phone's tool row).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: a new requirement, "A started token nothing is picked for".

## Impact

- `web/src/app/quickadd/startedToken.ts` (the started token: Escape, blur, another field, add), `web/src/app/QuickAdd.tsx`, `web/src/app/quickadd/quickAddLineTools.test.tsx`, `docs/quick-add.md`.
- No op, route, setting, string or dependency. The buttons write only the line, so offline and sync are unchanged.
