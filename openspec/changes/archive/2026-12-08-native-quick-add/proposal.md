# Native quick add (Android half)

Step 6 of the umbrella change `native-surfaces` (phase 3, with `native-lists-android`). Read the umbrella's design for views (D2), intents (D3), encrypted accounts (D6) and the promotion rule (D7), and `native-lists-android` for the list screens the sheet opens over.

## Why

Adding a task is the most frequent thing people do in the app, and with Native screens on it is the last web moment in the daily path. The round add button and the Inbox hold open the web sheet: the keyboard comes up a beat late, the field and its chips are the web's, and the sheet slides like a page. The milestone of phase 3 (M3) needs quick add native on Android, with the parsing that makes OpenTodo's quick add good: the same chips, the same task, offline.

## What Changes

- **A `quick-add` view the native sheet asks with each edit.** The native sheet asks the web app for the line it holds: the text, the caret, the list it was opened from and the tokens the person dismissed. The web app answers with the parse:
  - the recognised spans, to tint inside the field;
  - the chips with their words, each with a dismiss;
  - the unmatched tokens with their hint;
  - the dashed date chips while the line has no date, with the words each one inserts;
  - the pickers' options (the projects, the labels, the four priorities), each with the token it inserts.
  The answer comes from the same `parse()` and the same chips the web sheet draws. It is a `query`, asked at most every 30 ms while the person types.
- **A `quick-add` intent that adds.** The web app parses the line again, applies the defaults of the list it was opened from (`taskDefaults` and the sheet's `withDefaults`), creates the task through its own operations, and answers with the Undo token and "Added". Pasting several lines adds each line as a task, as the web sheet's paste offer does.
- **The native sheet on Android.** It rises over the screen with the keyboard already up. It holds:
  - the field, tinted as the person types;
  - the chips under it;
  - the tool row: a date menu, priority, project and label, each a native menu whose items insert the token the web app gave;
  - send.
  After an add the sheet stays open and empty for the next task. Back, a tap outside it or a swipe down closes it. Text left in it is kept until the next time it opens, as the web sheet keeps a draft.
- **Where it opens.** The frame's round add button and the Inbox hold open the native sheet. The add button in Notes still adds a note, and the hosted pages that open quick add themselves keep the web sheet.

Not **BREAKING**. No op field, no server change and no new environment variable. With Native screens off, quick add is the web sheet.

## Out of scope

- Notes on the new task, voice, files and the assistant's suggestions after an add. The sheet offers "More options" for them, which opens the web sheet with the line as typed.
- Log a win (Today's done group): it stays the web sheet with Log as done on.
- A native date picker with a calendar: the date menu offers the dashed chips' days and "Pick a date…", which opens the web date sheet for the line.
- iOS (`native-quick-add`'s iOS half, with `native-lists-ios`).

ROADMAP.md: "Native surfaces", phase 3.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: a native quick-add sheet on Android.
- `native-shells`: the `quick-add` view and intent.

## Impact

- New: `web/src/app/surfaces/quickAddView.ts` and its host; `mobile/android/app/src/main/java/app/opentodo/surfaces/add/`.
- Changed:
  - the contract: the `quick-add` view with its args and the `quick-add` intent, and `ShellChrome.addTask`, saying the add button adds a task;
  - the channel host;
  - the frame (the add button and the Inbox hold);
  - `docs/android-app.md`.
- Size: the view and the intent sit in the lazy channel chunk, so the web first load is unchanged. Android: about 0.05 MB.
