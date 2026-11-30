## 1. Focus screen

- [x] 1.1 A running break reads "Break · N min" (minutes left, rounded up) in place of the digits, without the state line, with End the break as the one primary button; End the break shows "Break over" and starts nothing (vitest `src/app/focus/focusView.test.tsx`)

## 2. Running indicator

- [x] 2.1 While a break is under way and no entry runs, the footer pill reads "Break 4:32", its body opens Focus, End the break inside it ends the break, the rail's menu offers Go to Focus and End the break, and the Focus screen shows no pill; a tracked entry keeps its own pill (vitest `src/app/timeTracking.test.tsx`)
- [x] 2.2 The bar's pill below 768 px reads "Break 4:32" and opens the Focus screen (vitest `src/app/timeTracking.test.tsx`)
- [x] 2.3 "Break · {n} min" and "Break {time}" in `messages.json` and every shipped catalog (`make i18n-check`)

## 3. Docs and check

- [x] 3.1 `docs/focus.md` says how a break shows on the screen and elsewhere, under 600 words (`make docs`, `make docs-check`)
- [x] 3.2 The focus suites and the tracking tests, eslint on the changed files, `tsc --noEmit` in web/, `make ui-lint`, `make i18n-check`, `make openspec-validate`
