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
- `chips` (`{ key, kind, text, field, spans, dismiss, color? }`), in the web sheet's order: `text` is the chip's words from the phone sheet's bar (`chipWords`), `field` the field's name for TalkBack, `spans` the parts of the line it was read from, `dismiss` the dismiss button's label ("Keep “Friday” as text");
- `unmatched` (`{ start, end, text }`), with the web sheet's words for each miss;
- `dates`: the dashed date chips while the line has no date (Today, Tomorrow, Next week);
- `tools`: Date, Priority, Project and Label, each with its label, its `range` and its options;
- `words`: the placeholder, send, "More options", "Understood", the tool row's name and "Close";
- `parsing`: false when the person turned parsing off on this device. The sheet then tints nothing and shows no chips;
- `locked`: true while the account is locked (D5).

An option is `{ id, label, color? }` and says what to put where, so Kotlin never builds a token or a date's words:
- a tool with a `range` (Priority and Project: the chip's range, or the end of the line; Label: the end of the line) has options with `insert`, the token the web sheet's tool inserts (`projectToken`, `labelToken`, the priority tokens), with the spaces it needs around it. Kotlin replaces the range with it.
- a date option (the dashed dates and the Date tool) has `line` and `caret`: the whole line with its date words replaced, as the web date picker writes them (`withDue`), and where the caret goes. "No date" is offered while the line has one.

The words of the date choices and the project tokens do not change from one keystroke to the next, so the host keeps them while its settings and project list hold.

### D2. Adding is an intent

The `quick-add` intent carries `line` (a `ShellQuickAddLine`), an optional `lines`, the pasted lines, and an optional `open` (D3). The web app does exactly what the web sheet's `onAdd` and `onAddMany` do:
- `parse`;
- `toTaskInput`, which creates unknown `@labels` through ops;
- `withDefaults(taskDefaults(route))`;
- `addToList`.

It answers `ShellIntentResult` with the Undo token and "Added", or "{n} tasks added" for several lines. An empty title is refused (`invalid`), as the web sheet refuses it. Offline, the intent waits in the channel like any other (umbrella D3), and the task is created locally and syncs later.

### D3. The native sheet

`QuickAddSheet` in `surfaces/add`:
- It is drawn in the frame's layer over any screen, native list or hosted page.
- It opens with the field focused and the keyboard requested in the same frame. The window's root takes the keyboard's height as padding (as it does for the page), so the sheet sits above the keyboard.
- The field is a `BasicTextField` whose visual transformation tints the spans with the kit's `accentSoft` and keeps the text as typed. Between two previews the tint and the dismissed spans move with the edits (the part before the edit stays, the part after it moves, a span the edit touched goes), so the tint never lags behind the words it marks.

Under the field:
- the chips row: the chips, then the unmatched tokens in the danger tone, then the dashed dates;
- the tool row: Date, Priority, Project, Label and More options as icons, and send, enabled with a title. Icons keep the row's width at any font size, so send stays on screen at 200%.

The keyboard's Send and a hardware Enter send; Shift+Enter is a new line. The chips carry the web sheet's field icons, and a miss is a neutral dashed pill, as on the web.

Each tool opens a sheet over the quick-add sheet with the tool's options, and an option goes where D1 says. Date offers the web sheet's quick choices and, on a dated line, "No date"; a calendar is a non-goal, and More options reaches the web sheet's. A chip's × adds its spans to `dismissed`, so the next query leaves them as words, as the web chip's dismiss does. TalkBack reads a chip as its field and words ("Project: Home") with the dismiss as its action.

After an add:
- the field empties at once and stays focused; a failed add gives the line back;
- the sheet's own toast, above the field, says "Added" with Undo;
- the sheet keeps the line's list.

The line left in the sheet when it closes is kept in memory and offered the next time it opens. It is dropped when the account locks or signs out.

"More options" closes the native sheet and sends the `quick-add` intent with `open: true`: the web sheet opens with the line, and the parts dismissed in the native sheet stay words there, for notes, voice and files; nothing is added. `open-quick-add` keeps no args, so an older shell's intent stays valid.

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
- the preview under 2 ms of CPU for a 120-character line on the web side, with 40 projects and 20 labels, kept by `quickAddView.perf.test.ts` in `vitest.perf.config.ts`. Measured about 0.6 ms; it was about 4 ms before the date words and project tokens were kept between keystrokes (D1), because each date choice reads its words back through the parser and each project token looks the whole list over.

Measured on the OnePlus 6 (release APK at `d7daf19e`, 3.1; rows in `mobile/AUDIT.md`):
- the sheet is drawn 31 ms after the tap (median of five, 2 frames). The keyboard is up after 133 ms: Gboard on Android 11 shows in one frame, without an animation, and the sheet moves with it in that frame. Nothing lags behind the keyboard, so `WindowInsets.ime` animation is not needed for this phone;
- a keystroke's tint and chips follow in 33 to 36 ms, both in the same frame (budget 50 ms);
- while typing 94 characters one at a time (`adb input`), p99 is 25 to 28 ms against the web sheet's 53 to 65 ms, with no long frame. The native sheet draws about four frames a keystroke against the web sheet's two, and a third count as janky through "high input latency". That flag may come from `adb`'s injected events, but only the native sheet has it: what redraws is looked at in `native-lists-polish`.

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
