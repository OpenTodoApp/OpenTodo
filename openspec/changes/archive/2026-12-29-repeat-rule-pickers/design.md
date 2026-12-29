# Design

## D1 The sentence (chosen: B)

The workbench proposal `Proposals/repeat-rule-pickers` drew three alternatives: **A · Form** (every choice in sight), **B · Sentence** (the rule as words to tap) and **C · Steps** (three questions). The maintainer chose **B** in Factory (OT-1478). It uses the routine editor's sentence pattern (`WordButton` in `web/src/ui/RoutineWords.tsx`, docs/design-patterns.md) rather than a new one; the decision is recorded in docs/design-decisions.md. The proposal file is deleted with this change.

The sentence is two whole messages, `{often} {when}, {end}` and `{often}, {end}`, so each language orders it; the words carry their own preposition ("on days {days}", "on the last day"), so a language can make them agree. `often` reuses the rule-words messages.

## D2 Choices and rules

`repeatPick.ts` maps a parsed rule to choices (`pickOf`) and choices to the text typing would store (`ruleText`), parsed by `parseRule` for its canonical form (`ruleOfPick`). Open parts are filled from the due date (today without one): weekly on its weekday, monthly on its day. Every N months on the due day alone writes `every N months`. A combination that does not parse is shown, not written.

Every choice writes at once through `recurrenceUndoable`, one undo step and one `recurrence` field op like a preset; offline it applies locally and converges by last writer wins. A rule written by the choices that comes back (late, or in its 1.0-readable form) does not reset them; any other rule reopens them.

## D3 Budget

No new chrome above a list; the segment is inside the When popover. No shortcut. Data model: none.
