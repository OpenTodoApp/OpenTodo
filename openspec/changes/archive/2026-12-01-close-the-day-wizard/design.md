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
- A step already seen shows the check of a done step; its spoken status stays "seen", and What moves says "decided, not moved yet" (a `status` callback on `ReviewProgress`), so "Carry-over is one batch" still holds.
- `CloseProgress` goes.
- Alternative considered: keep the dots in the header. Rejected: the owner asked for one family, and the numbered stepper already fits 375 px with three steps.

**D2. The weekly review's step card.**
- Each step is a `StepCard` with its icon (What got done `circle-check-big`, What moves `arrow-right`, Tomorrow's first thing `sunrise`), "Step n of 3", the title (still `#close-step-title`, focused on each step) and the step's lead line as the first line of the card's body (the figures; All to tomorrow on What moves).
- Back / Next are in the card's footer (`navInside`), with "Close the day" as a ghost button before Next on the first two steps and the primary on the last. `StepCard` gains `secondary`, `titleId` and data hooks; the weekly review renders as before.
- Alternative considered: a Close-only card. Rejected: one component keeps the two screens from drifting again.

**D3. One Undo for the wizard.**
- The screen keeps a stack of what was done in it, newest last: each choice records the decisions and first thing it replaced (device state), and each write on the Done step records its batch id.
- Undo pops one: a choice puts the decisions and the first thing back; a batch is undone like the toast's Undo (`undoToast`), with its message.
- The button sits at the end of the step card's header, on every step, shown only while the stack has something, with the tooltip "Undo · Ctrl+Z". `close.undo` (`Ctrl`/`⌘`+`Z`, view scope, overriding `global.undo`) does the same; with an empty stack it yields, so the device's ordinary Undo runs. Text fields keep their own undo (the shortcut does not fire while typing).
- No-op choices (the decision a row already has, All to tomorrow with nothing changed) record nothing.
- Alternatives considered:
  - Undo only through the device's batch log. Rejected: decisions are device state by design (redesign D5) and never reach the log.
  - Always showing a disabled Undo. Rejected: a dead control on every step is noise; the header has room for it to appear without moving anything else.

**D4. Ticks on What got done.**
- Each row's tick is a checkbox named by the task's title. Unticking writes the ordinary reopen (`completeUndoable`, the list's own path) with its toast; ticking again completes it. A task the user may not edit keeps a disabled tick.
- The rows shown since the step opened stay in place, so an unticked row is still there to tick again; the figures and What moves follow the live rows (the task is open in Today again, so What moves lists it with Tomorrow).
- Alternative considered: a "Not done" item in a row menu. Rejected: the tick is already there and already means done.

**D5. A compact row menu.**
- The row menu is `anchored` (a small panel next to ⋯ below 640 px too, never a sheet) and `w-max`; its two items carry icons (`calendar-check`, Today's icon, and `circle-check-big`), so the item column is no longer an empty gutter. The menu and item primitives are untouched.

**D6. Undo after closing.**
- Done for today offers Undo (secondary, next to the primary "Back to Today") for the batch the close just wrote; "Reopen the day" stays where there is no such batch (the header and Today's row).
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
- [Phone footer with Back, Close the day and Next] → Close the day tightens its padding below 640 px and Next takes the rest of the row; checked at 360 and 390 px.
