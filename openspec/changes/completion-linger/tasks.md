## 1. The preference

- [ ] 1.1 Declare `completion_pause` on `user_prefs` in `internal/sync/ops.go` `Schema`; `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then `go test ./internal/sync`
- [ ] 1.2 Test first: only `on` reads as on; missing and unknown values read as off with no write (vitest, new `web/src/lib/completionPausePref.test.ts`)
- [ ] 1.3 The reader and writer (`web/src/lib/completionPausePref.ts`); `npm test` in `web/`
- [ ] 1.4 Test first: the switch sits beside Haptic feedback and Task completion sound, is off by default, and toggling it writes one op and changes neither neighbour (vitest for `AppearanceSection.tsx`)
- [ ] 1.5 The switch, its label through `t()` in every catalog; `make i18n-check`

## 2. The pause

- [ ] 2.1 Test first: with the preference on, `markCompleted` keeps the row departing for `PAUSE_MS` and then for the moment; under reduced motion for `PAUSE_MS` then the fade; under no motion for `PAUSE_MS` then gone; with it off, exactly today's timings (vitest for `web/src/app/motion.ts` with fake timers)
- [ ] 2.2 The `hold` phase in `motion.ts`
- [ ] 2.3 Test first: the op and the counts change before the pause starts, and the Undo toast is shown at once (vitest over `completeWithUndo`)
- [ ] 2.4 Test first: a second activation of the check during the pause reopens the task through the same undo handler, writes one reopening op, and the row stays; after the pause the check is gone (vitest)
- [ ] 2.5 The check stays interactive during `hold` and runs the undo handler
- [ ] 2.6 Test first: the selection bar, a routine and a remote op do not pause (vitest)
- [ ] 2.7 Each other `completeWithUndo` surface (dashboard, Plan, Triage, calendar slots, assistant task blocks) checked with the switch on: it pauses where it draws departing rows and is otherwise unchanged; findings recorded in design D4
- [ ] 2.8 Three rows completed by key within half a second each pause on their own and leave in order; the cursor moves on at once (vitest)

## 3. Checks and docs

- [ ] 3.1 Looked at on the web at 1280 and 390 px and in the iPhone and Android apps: Today and a project sorted by date, light and dark, reduced motion on and off; `make preview`, `make shots`, before and after shots for the pull request
- [ ] 3.2 `PAUSE_MS` checked against the recording in #2579 on a phone; design D2 updated if it changes
- [ ] 3.3 `docs/` page for Appearance settings names the switch; `make docs` and `make docs-check`
- [ ] 3.4 `changelog.d/Added/completion-linger.md`
- [ ] 3.5 `make bundle-budget` and `make check` pass
