# Proposal

## Why

The owner's pre-release review of Close the day ([#2403](https://github.com/OpenTodoApp/OpenTodo/issues/2403)):

- On the first step there is no way to undo what you did there, and no Undo anywhere in the wizard. A task ticked by mistake during the day shows up under What got done with no way back short of leaving the ritual; a decision on What moves can only be clicked over; the Undo of the close itself lives in a toast for ten seconds.
- The wizard does not look like its family. `close-the-day-redesign` dropped the card for three dots in the header and a bare section, while the weekly review keeps its numbered stepper and one step card. Two guided reviews, two looks.
- The row menu (Keep in Today, Done already) is bigger than its two items: a 224 px panel with an empty check column, and on a phone a full-width sheet titled "More for <the task's title>".

## What Changes

- **One wizard look.** Close the day uses the weekly review's stepper (numbered circles with the step names; no phase row, since the page title already says Close the day) above one step card: the step's icon, "Step 1 of 3", the title, the step's lead line in the card, Back at the start of the card's footer and Close the day / Next at its end.
- **Undo in the wizard.** The step card's header carries Undo whenever something done in this Close the day can be undone, newest first: a row's decision, All to tomorrow, a later day, tomorrow's first thing, or a task ticked open on the first step. `Ctrl`/`⌘`+`Z` does the same; with nothing done here, it is the ordinary Undo.
- **The first step can fix a completion.** Each tick on What got done is a checkbox. Unticked, the task is open again (one ordinary write, with its toast), joins What moves and leaves the figures; the row stays so it can be ticked again.
- **Undo after closing.** Done for today offers Undo for the close it just made. The evening is put back, and the screen returns to the step it was closed from with the decisions kept. Undoing the close from its toast or `Ctrl`/`⌘`+`Z` does the same.
- **A compact row menu.** Keep in Today and Done already open as a small menu next to the row's ⋯ on every width, each with an icon, as wide as its items.
- Keyboard flow is unchanged; the one new key is `Ctrl`/`⌘`+`Z` in the screen's own scope.
- No new op field, entity, route, setting or dependency. Not **BREAKING**.

Out of scope:
- Task rows (owned by the task-list work), the popover and menu primitives (owned by the pickers work).
- The weekly review, Daily check and Monthly look themselves, beyond the stepper and step card they share.
- What the close writes and how Reopen works.

Roadmap: advances "UX polish (2026-11 feedback)", after `close-the-day-redesign`.
