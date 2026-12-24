# Design

## Context

See proposal.md for why. What exists, read in main 06a8bf99:

- The web app's dictation normalises spoken forms with `normalizeSpoken` (`web/src/lib/voice/spoken/`, languages en, de, it, fr, es, pt) before quick add reads the line.
- The iOS app reaches the web app's engine in a hidden run (`TaskEngine`, change `app-intents-engine`). `TaskEngine.add` sends a `quick-add` intent with a `ShellQuickAddLine`; the watch's + already uses it (`WatchLink.received`).
- The open change `apple-shortcuts` specifies the Add task intent with a capture queue for a phone that cannot run the engine (locked, server away), the quick-add control and the lock-screen Add button. Its tasks 1.x, 2.1–2.3, 2.6 and 3.x are not done.
- The watch app opens text input only on a touch (`OpenTodoWatchApp.swift`); watchOS 11 lets a view take the double-tap gesture as its primary action.
- Email: `internal/email` turns a message into a task with the subject as title; `POST /api/v1/quick-add/parse` (`internal/httpapi/quickadd.go`) already builds a `quickadd.Context` from the account.
- iOS is not compiled in CI at the moment (no macOS runner is assigned); TestFlight is the first build.

## Goals / Non-Goals

**Goals:** every hands-free door yields the same task as typing the line; each item ships as its own small pull request.

**Non-Goals:** new surfaces in the car (phase 2), new third-party services (phase 3), any change to the op schema.

## Decisions

### D1. Siri Add task is `apple-shortcuts`, finished as written

The capture queue in `apple-shortcuts` already answers the hard case (a locked phone, a server away, an encrypted account locked) without losing the line. Building another path through `TaskEngine.add` alone would lose a line whenever the hidden run cannot start. So this change does not respecify Siri: it finishes `apple-shortcuts` and adds only D2's `spoken` mark to what the queue and the intent carry. Alternative considered: Add task straight through `TaskEngine.add` like the watch; simpler, but it fails on a locked phone, which is exactly the car and bed case.

### D2. A `spoken` mark, normalised in the web app

`ShellQuickAddLine` and a capture queue entry gain an optional `spoken: true`. The shells set it for dictated text (the Add task intent always; the watch when its text came from dictation, which watchOS does not tell apart from scribble, so the watch's + always marks it: spoken forms never touch a line without their cue words, so a scribbled line reads the same). The web app runs `normalizeSpoken` with the account's quick-add languages and its projects and labels, then quick add. Normalising in Swift was rejected: the forms live in TypeScript with their tests, and duplicating them would drift.

Request phrases ("remind me to", "add a task", "ricordami di"…) go into each language's spoken-forms file as a `leading` list, removed only at the start of a spoken line and only when words follow.

### D3. The Android tile opens the existing "Add task" shortcut

A `TileService` whose click calls `startActivityAndCollapse` with the same intent as the app icon's "Add task" shortcut (`ShortcutActivity`), wrapped in `unlockAndRun` when the keyguard is locked. No state, no data, so the tile is always `STATE_INACTIVE` with the app's add icon. Android 14 needs the `PendingIntent` form of `startActivityAndCollapse`; older versions the `Intent` form.

### D4. Watch double tap

`.handGestureShortcut(.primaryAction)` on the new-task screen's text field link, available from watchOS 11; older watches ignore it behind `if #available`.

### D5. Voice note to tasks reuses the assistant's skill

One more command among the open note's assistant commands (`noteAssistantCommands`, next to Propose labels), shown on the same terms: the assistant on the server, enabled, available and consented. It sends one reviewed turn about the note with the `capture` skill, the way Tidy the words does for a voice note, so the note's words, written down from the recording, are the material. No new screen and no new string: the label reuses the skill's name "Turn this into tasks". Any note gets it, not only voice notes, because a typed list of things to do is the same case.

### D6. Email subject read only for written messages

A forwarded or replied subject describes someone else's mail, and its dates are not the user's ("Fwd: Meeting tomorrow" read on Friday would be wrong). Only a subject without a prefix is parsed. The context builder of `handleQuickAddParse` moves to a function both use, so the email path reads lines exactly like the parse route; the shared vectors keep the Go parser pinned to the web one. A subject with a reminder, time spent, a sector or an assignee is not read at all, because those need a second entity or a member lookup the email job does not make; an unknown label goes back into the title, because the email job creates no labels. The context builder now lives in `internal/quickadd/account`, used by both the parse route and the email processor.

## Risks / Trade-offs

- [iOS changes cannot be compiled in CI right now] → keep Swift changes small, mirror existing code, and check on TestFlight before the next release notes mention them.
- [A request phrase removed from a title the user meant] → only at the start of a spoken line, never for typed text.
- [Email subjects that look like dates by accident ("Report 2026")] → quick add already needs a date cue; a wrong read is visible as a chip-free title plus a date the user can clear. Forwarded mail is excluded.
- [Double tap taken by another control] → only the new-task screen sets it.

## Migration Plan

None: every part is additive. Rolling back a part is reverting its pull request.
