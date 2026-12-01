# Design

## Context

Observed (`web/src/app/review/CloseDay.tsx`, `CloseProgress.tsx`, `CarryOver.tsx`, `DoneForToday.tsx`):
- The header holds "Close the day" and three dots (`CloseProgress`); the step is a bare section with an `h1`-sized title and a rule above Back / Close the day / Next.
- The weekly review (`ReviewView.tsx`) shows `ReviewProgress` (numbered circles, step names, phase names) above one `StepCard` (icon, "Step 1 of 7 · Get clear", title, badge; Back / Next under the card).
- What got done is read-only. Decisions and the first thing are device state; the only Undo is the close's toast. The device's batch log (`lib/undo.ts`, `lib/undoHistory.ts`) backs the toast and the global `Ctrl`/`⌘`+`Z`.
- The row menu is the overlay `Menu` with two `MenuItem`s: the default 224 px width, and a sheet below 640 px.

## Goals / Non-Goals

**Goals:** one look for the guided reviews; an Undo you can see on every step; a way back from a mistaken tick and from a close; a menu the size of its content.

**Non-Goals:** new decisions, a new write path, changes to task rows or to the overlay primitives.

## Decisions

**D1. The weekly review's stepper.**
- `ReviewProgress` takes Close the day's three steps in one phase whose name is empty; an empty phase name draws no phase row and leaves the spoken position as "Step 1 of 3".
- A step passed is drawn and spoken alike: done, with a check; What moves is drawn with an arrow and spoken "decided, not moved yet" (`status` and `doneIcon` callbacks on `ReviewProgress`), so "Carry-over is one batch" still holds.
- `CloseProgress` goes.
- Alternative considered: keep the dots in the header. Rejected: the owner asked for one family, and the numbered stepper already fits 375 px with three steps.

**D2. The weekly review's step card.**
- Each step is a `StepCard` with its icon (What got done `circle-check-big`, What moves `arrow-right`, Tomorrow's first thing `sunrise`), "Step n of 3", the title (still `#close-step-title`, focused on each step) and the step's lead line as the first line of the card's body (the figures; All to tomorrow on What moves).
- Back / Next are in the card's footer (`navInside`), with "Close the day" as a ghost button before Next on the first two steps and the primary on the last. `StepCard` gains `secondary`, `titleId` and data hooks; the weekly review renders as before.
- Alternative considered: a Close-only card. Rejected: one component keeps the two screens from drifting again.

**D3. One Undo for the wizard.**
- The screen keeps a stack of what was done in it, newest last: each choice records the decisions and first thing it replaced (device state), and each write on the Done step records its batch id.
- Undo pops one: a choice puts the decisions and the first thing back; a batch is undone like the toast's Undo (`undoToast`), with its message. A batch already undone elsewhere (its toast, `Ctrl`/`⌘`+`Z`) is skipped, read live from the device's batch log, and a redo of it brings it back in its place, so the two stacks never disagree.
- The button sits at the end of the step card's header, on every step, shown only while the stack has something, with the tooltip "Undo · Ctrl+Z". `close.undo` (`Ctrl`/`⌘`+`Z`, view scope, overriding `global.undo`) does the same; with an empty stack it yields, so the device's ordinary Undo runs. Text fields keep their own undo (the shortcut does not fire while typing).
- No-op choices (the decision a row already has, All to tomorrow with nothing changed) record nothing.
- Alternatives considered:
  - Undo only through the device's batch log. Rejected: decisions are device state by design (redesign D5) and never reach the log.
  - Always showing a disabled Undo. Rejected: a dead control on every step is noise; the header has room for it to appear without moving anything else.

**D4. Ticks on What got done.**
- Each row's tick is a checkbox named by the task's title. Unticking writes the ordinary reopen (`completeUndoable`, the list's own path) with its toast; ticking again completes it. A task the user may not edit keeps a disabled tick.
- The screen keeps every task it showed as done for as long as it is open, so an unticked row is still there after leaving the step and coming back. What moves lists every unticked task that Today does not list (an undated task, one due later) next to Today's, with "Reopened" as its reason, so nothing unticked drops out of the evening.
- Such a row starts with no choice selected and stays as it is when the day closes (Keep, counted as kept): "not done after all" says nothing about its date, so the close must not give an undated task, a later task or a Someday task an earlier date. Tomorrow, Later, Someday or Done already chosen for it apply as on any row; its menu says "Leave as it is" instead of "Keep in Today", which it never was in.
- All to tomorrow resets the rows Today lists to Tomorrow and leaves a reopened row's own choice alone, so one key cannot date tasks the person never planned for today. Rejected: applying it to every row, which would quietly undo the default above.
- Alternative considered: a "Not done" item in a row menu. Rejected: the tick is already there and already means done.

**D5. A compact row menu.**
- The row menu is `anchored` (a small panel next to ⋯ below 640 px too, never a sheet) and `w-max`; its two items carry icons (`calendar-check`, Today's icon, and `circle-check-big`), so the item column is no longer an empty gutter. Their `h` and `d` keys show only with a fine pointer. The menu and item primitives are untouched.
- Below 640 px the ⋯ stays on the title's line and the three-way choice takes the line under it, each option as wide as its word plus a share of the row (`fill`), so the longest word (Russian "Когда-нибудь") stays whole and nothing scrolls sideways at 360 px. From 640 px up the row is one line as before.
- All to tomorrow sits in the card's header next to Undo from 640 px up, and leads the list below it.

**D6. Undo after closing.**
- Done for today offers Undo (secondary, next to the primary "Back to Today") for the batch the close just wrote, for as long as Reopen would be offered (until the closed day ends); "Reopen the day" stays where there is no such batch (the header and Today's row). An Undo whose batch is gone or restores nothing leaves Done for today shown and offers Reopen in its place.
- When the close's stamp leaves the review row after it was read back (Undo here, the toast's Undo, `Ctrl`/`⌘`+`Z`), the screen returns to the step it was closed from, decisions kept, focus on the step's title. A newer close or a reopen on another device does the same.

## Data model

No change. No op field, no entity; every write is an existing one (a reopen or completion, the close batch, its undo). `TestGeneratedOpSchema` is untouched.

## Interface budget

- Chrome above the first item: the page header (one row) and the stepper; the step card's header is the step's own title, as in the weekly review.
- One scroll region. No sidebar change. One new shortcut (`close.undo`), registered in the view scope with an explicit override of `global.undo`.

## Size

No dependency. The review chunk is lazy; `CloseProgress` goes and `ReviewProgress`/`StepCard` are already in it, so the chunk shrinks slightly and the first load is untouched.

## Risks / Trade-offs

- [Unticking on the first step writes at once, unlike the rest of the ritual] → it is the same reopen as the task list, with its toast and Undo, and the wizard's Undo reverses it; nothing else on the step writes.
- [`Ctrl`/`⌘`+`Z` means "undo in the wizard" here] → with nothing done here it falls through to the ordinary Undo, and the wizard's steps are what the person just did.
- [Phone footer with Back, Close the day and Next] → below 640 px the first two steps show Back and Next only (Close the day is on the last step, and Enter closes from it); checked at 360 px in English, German, French, Russian and Arabic, with no sideways scroll and no wrapped label.
