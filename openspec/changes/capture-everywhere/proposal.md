# Capture everywhere: one line, every door, one Inbox

## Why

People think of tasks where their hands are busy: in the car, on a walk, in bed. A user asked on Discord to add "rotate tires on Monday p2" by voice from Android Auto, and another asked for "capture zones". OpenTodo already has many ways in (quick add, share sheet, extension, email, voice notes, Siri actions, the watch's +), but the hands-free ones stop short: Siri can only open quick add, a dictated line is read without the spoken forms the web quick add understands, the watch needs two taps, Android has no system-wide "add" button, a voice note never becomes tasks, and an email's subject is never read as a quick-add line. The maintainer chose direction B, "one line everywhere" (2026-12-24); this change is its phase 1, made only of enhancements to what exists.

## What Changes

- **Siri Add task and the Control Center control**: finish the open change `apple-shortcuts` (its capture queue, Add task intent, quick-add control and lock-screen Add button) as written there. Nothing in its specs changes; this change only adds that the line is read as speech (below).
- **Spoken lines from Siri and the watch**: a line that reached the app by dictation outside the web view (Siri, Shortcuts, the watch's +) is normalised with the same spoken forms as web dictation ("priority two", "hashtag home", "at nine thirty"), and a leading "remind me to" (and its translations) is dropped before quick add reads it.
- **Android Quick Settings tile "Add task"**: a tile that opens the native quick add with the keyboard up, from any screen.
- **Watch: double tap**: in the watch app's new-task screen, the double-tap gesture opens dictation, so the Add complication plus a double tap starts speaking without a second touch.
- **Voice note to tasks**: a voice note's menu offers "Turn into tasks" when an assistant model is available; it opens the assistant's existing skill with the note's words, and nothing is saved until the person confirms.
- **Email subject as a quick-add line**: a message the user wrote to their address (no reply or forward prefix) has its subject read as a quick-add line in the account's languages, so "Rotate tires Monday p2" arrives due Monday with priority 2.

Not **BREAKING**: no op field changes, no new route, no new environment variable, no new dependency.

## Out of scope

- Android Auto, CarPlay apps and Gemini AppFunctions (phase 2 of direction B, its own change).
- A Google Tasks bridge or a Telegram bot (new features, phase 3, only if decided).
- Splitting one dictated line into several tasks outside the assistant.

ROADMAP.md: none; this is an enhancement round of capture (the scope rule of 2026-12-22 allows enhancements and multi-device support).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `voice-capture`: spoken normalisation also for lines dictated through Siri, Shortcuts and the watch.
- `native-shells`: the Android Quick Settings tile.
- `native-surfaces`: double tap opens dictation on the watch.
- `voice-notes`: "Turn into tasks" from a voice note.
- `email-capture`: the subject of a message the user wrote is read as a quick-add line.

## Impact

- Web: `web/src/lib/voice/spoken/` (leading "remind me to" phrases), the quick-add intent and capture filing in `web/src/app/surfaces/` and `web/src/lib/shellCaptures.ts`, the voice note menu.
- iOS: `mobile/ios` (finishing `apple-shortcuts`; a `spoken` flag on the line sent by the watch link and the Add task intent), `OpenTodoWatch` (double tap).
- Android: a `TileService` and its manifest entry in `mobile/android`.
- Server: `internal/email` reads the subject with `internal/quickadd` in the account's context, as `POST /api/v1/quick-add/parse` does.
- Contract: `ShellQuickAddLine` gains an optional `spoken` boolean (additive).
