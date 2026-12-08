# Design: native-quick-add (Android half)

## Context

- **Web quick add.** It is specified by `natural-language-capture`: tokens, live preview chips, dismissal, deterministic parsing, the per-device toggle, quick add tools on a phone, pasting several lines and unmatched tokens. The phone sheet `QuickAddSheet.tsx` draws the shared `QuickAdd` (`layout="sheet"`) as follows:
  - a textarea tinted behind by `QuickAddTint`;
  - chips and tools in `quickadd/SheetBar.tsx`;
  - its date picker (`LineDatePicker`);
  - suggestions as a token is typed (`TokenSuggest`);
  - the paste offer.
- **The parser.** `parse(line, ctx)` (`lib/nlp/parse.ts`) is pure, synchronous and offline, and runs on every keystroke. `toTaskInput` turns its result into the task's fields; it creates unknown `@labels`. The sheet then adds the list's defaults (`taskDefaults`, `withDefaults`) and creates the task through `addToList` → `createTaskThenSuggest` → ops.
- **The channel.** It already answers one-shot `query` requests from a view's provider (`shellChannel.ts`), and remembers intents by id for ten minutes, so a resent intent is not applied twice.
- **The frame today.** Its add button sends `open-quick-add`, and the Inbox hold sends the `tab` intent with `hold`. Both end in the web sheet.

## Goals / Non-Goals

**Goals:** a native sheet that is up with the keyboard in the first frame after the tap; the same chips as the web sheet for the same line; the same task created, offline included; no task semantics in Kotlin.

**Non-Goals:** notes, voice, files, suggestions after an add, a calendar date picker, Log a win, iOS.

## Decisions

### D1. The parse is a `query` of a `quick-add` view

The contract gains the view `quick-add`. Its args are `ShellQuickAddLine`:
- `text`;
- `caret`;
- `route`, the list the sheet was opened over, for the defaults and the project in the parse context;
- `dismissed`, the spans the person dismissed.

The sheet sends it as a `query` (the channel's one-shot read), never a subscription, so typing does not pile up subscriptions. It asks at most every 30 ms, and a newer answer replaces an older one by the query's order: an answer to an older query than the one drawn is dropped.

The answer, `ShellQuickAddPreview`, holds:
- `spans` (`{ start, end, kind }`), for the tint;
- `chips` (`{ key, kind, text, start, end }`), in the web sheet's order, each with its words from `chipText`;
- `unmatched` (`{ start, end, text, hint }`);
- `dates`: the dashed date chips while the line has no date, each `{ label, insert }`;
- `tools`: the four tools, each with its label and its options. An option is `{ id, label, insert, color? }`. Project options are the projects the person may add to, label options the labels, priority options P1 to P4.
- `words`: the placeholder, send, "Added", "More options", "Pick a date…" and the dismiss label.
- `parsing`: false when the person turned parsing off on this device. The sheet then tints nothing and shows no chips.

An option's `insert` is the token the web sheet's tool inserts (`startToken`), worded in the person's language. Kotlin inserts it at the caret, with a space, and never builds a token itself.

### D2. Adding is an intent

The `quick-add` intent carries `ShellQuickAddLine` and an optional `lines`, the pasted lines. The web app does exactly what the web sheet's `onAdd` and `onAddMany` do:
- `parse`;
- `toTaskInput`, which creates unknown `@labels` through ops;
- `withDefaults(taskDefaults(route))`;
- `addToList`.

It answers `ShellIntentResult` with the Undo token and "Added", or "{n} tasks added" for several lines. An empty title is refused (`invalid`), as the web sheet refuses it. Offline, the intent waits in the channel like any other (umbrella D3), and the task is created locally and syncs later.

### D3. The native sheet

`QuickAddSheet` in `surfaces/add`:
- It is drawn in the frame's layer over any screen, native list or hosted page.
- It opens with the field focused and the keyboard requested in the same frame: `WindowInsets.ime` lifts it with the keyboard's own animation.
- The field is a `BasicTextField` whose visual transformation tints the spans with the kit's `accentSoft` and keeps the text as typed.

Under the field:
- the chips row: the chips, then the unmatched tokens in the danger tone;
- the tool row: Date, Priority, Project, Label;
- the send button, enabled with a title.

Each tool opens the kit's `ActionSheet` with the tool's options. Date offers the dashed chips' days and "Pick a date…". An option inserts its token at the caret. A chip's × adds its spans to `dismissed`, so the next query leaves them as words, as the web chip's dismiss does.

After an add:
- the field empties and stays focused;
- the frame's toast says "Added" with Undo;
- the sheet keeps the line's list.

The line left in the sheet when it closes is kept in memory and offered the next time it opens. It is dropped when the account locks or signs out.

"More options" closes the native sheet and sends `open-quick-add` with the line (the intent gains an optional `text`), so the web sheet opens with it for notes, voice and files.

### D4. Where the native sheet opens

The `chrome` event gains `addTask`: true when the add button adds a task on this page. It is false in Notes, where it adds a note. With Native screens on and the web app's `quick-add` view present:
- the add button opens the native sheet when `addTask` is true, and otherwise sends `open-quick-add` as today;
- the Inbox hold sends `tab` without `hold`, so the page goes to the Inbox, and opens the native sheet over it with the route `/`.

A web app without the view (an older server) never sets `addTask`, and the frame keeps today's behaviour.

### D5. Locked and encrypted accounts

While the account is locked, the view answers `locked: true` and the frame opens the web sheet instead, which shows the lock as it does now. An encrypted account's line is never kept on the device beyond the open sheet: the draft is dropped when the sheet closes.

### D6. Performance

These budgets are measured on the OnePlus 6 and recorded in this design:
- the sheet and the keyboard up within one frame of the tap (the IME's animation aside);
- a keystroke's tint and chips within 50 ms, which is the query, the parse and the draw;
- the parse itself under 2 ms for a 120-character line on the web side, kept by a perf test in `vitest.perf.config.ts`.

## Data model, size and budget

- Data model: none. The intent creates tasks through the existing ops.
- Web first load: unchanged, because the provider and the intent handler are in the lazy channel chunk.
- Android: about 0.05 MB.
- Interface budget: the web phone sheet's, with one field, one chips row, one tool row of four and send.

## Risks / Trade-offs

- [The channel's round trip makes the tint lag the typing]
  - The text is native and never waits. Only the tint and chips follow, at most 50 ms later. A stale answer is dropped.
- [A token the person types that the parser later reads differently]
  - Nothing is decided in Kotlin. The add parses the line again on the web side, so the task is what the chips said at send.
- [Two sheets, two behaviours]
  - The native sheet offers the web sheet's core. "More options" hands the line to the web sheet for the rest, and the device check compares both on the same lines.

## Migration Plan

Behind Native screens, and only when the page sets `addTask`. To roll back, ship an app release whose frame no longer opens the native sheet; the web app's view and intent then stay unused.
