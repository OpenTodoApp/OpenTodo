# Tasks

Web tasks run `npm test` and `npm run build` in `web/`; server tasks `go test ./...`; iOS tasks `make ios` on a Mac (TestFlight while CI has no macOS runner); Android tasks `./gradlew testDebugUnitTest` in `mobile/android`. `make check` runs before the last task.

## 1. The spoken line (web and contract)

- [x] 1.1 `web/src/lib/voice/spoken/`: a `leading` list of request phrases per language, removed at the start of a spoken line when words follow. Verified by `spoken.test.ts` ("remind me to call Marco" → "call Marco", "remind me to" alone unchanged, Italian and German cases).
- [x] 1.2 Contract: `ShellQuickAddLine.spoken?: boolean` (and the capture entry's `spoken` in `apple-shortcuts`' fixture), generated for Swift and Kotlin. Verified by `make bridge-contract` and the fixture tests.
- [x] 1.3 The `quick-add` intent and capture filing run `normalizeSpoken` with the account's languages, projects and labels when `spoken` is set. Verified by a surfaces test: "rotate tires on Monday priority two" with `spoken` → due Monday, p2; the same without `spoken` → title unchanged.
- [x] 1.4 Docs: `docs/quick-add.md#voice` and `docs/ios-app.md` say Siri and the watch understand the spoken forms. Verified by `make docs-check`.

## 2. Siri Add task and the control (finish `apple-shortcuts`)

- [x] 2.1 Do `apple-shortcuts` tasks 1.1–1.4, 2.1–2.3 and 3.1–3.3; the web app reads every capture as a spoken line, so the entry needs no flag. Verified by the tests named in those tasks.
- [x] 2.2 `WatchLink.received` sends `spoken: true` for `.add`. Verified by `WatchLinkTests`.
- [ ] 2.3 Device run on TestFlight: Siri on a locked phone, offline, and from CarPlay; record the CarPlay result in `mobile/README.md` (it decides phase 2's first step).

## 3. Android tile

- [x] 3.1 `AddTaskTileService` and its manifest entry, with the label of the icon's "Add task" (already in every shipped language) and the add icon. Verified by `AddTaskTileTest` (the tile opens the shortcut's address, only the system binds it) and the Android build in CI.
- [x] 3.2 Docs: `docs/android-app.md` names the tile next to the icon shortcuts. Verified by `make docs-check`.

## 4. Watch double tap

- [x] 4.1 `.handGestureShortcut(.primaryAction)` on the new-task field behind `if #available(watchOS 11, *)`. Verified by the watch target building in `make ios`.
- [x] 4.2 Docs: `docs/ios-app.md#apple-watch` mentions double tap. Verified by `make docs-check`.
- [ ] 4.3 Device run on TestFlight: a double tap in the Add view starts dictation on a watch with the gesture.

## 5. Voice note to tasks

- [x] 5.1 "Turn this into tasks" among the open note's assistant commands, shown with the assistant on the server, sending one reviewed turn with the capture skill. Verified by `noteAssistant.test.ts` (shown/hidden, the turn) and `make i18n-check`.
- [x] 5.2 Docs: `docs/voice-notes.md` and `docs/assistant-capture.md`. Verified by `make docs-check`.

## 6. Email subject

- [x] 6.1 Move the account context builder out of `handleQuickAddParse` and use it in the email job; parse a prefix-free subject and write the parsed fields in the task's batch. Verified by `go test ./internal/email/... ./internal/httpapi/...` with cases: written subject with date and priority, forwarded subject unchanged, encrypted account keeps `#home` in the title.
- [x] 6.2 Docs: `docs/email.md` (the "not applied yet" line becomes the rule). Verified by `make docs-check`.

## 7. Wrap up

- [x] 7.1 Changelog entry (in the 1.29.0 notes) and `make check` green on the merged pull request.
- [ ] 7.2 Archive the change once 2.3 and 4.3 are done.
