## 1. The link

- [x] 1.1 `shellUrlAction` reads `/task/<id>?complete` from the task's own address only; the widget's root form is unchanged (vitest `src/lib/shellActions.test.ts`)
- [x] 1.2 The visible app asks and writes nothing until the answer; a background run neither asks nor completes (vitest `src/lib/shellActions.test.ts`)
- [x] 1.3 Complete completes the task, Cancel writes nothing, an unknown task gets Close alone (vitest `src/app/completeLink.test.tsx`)
- [x] 1.4 The user guide: the Android app page (NFC tag) and the iOS app page (Shortcuts automation) (`make docs-check`)

## 2. Check

- [x] 2.1 `npm test` and `npm run build` in web/, `make bundle-budget`, `make i18n-check`, `make openspec-validate`, `make docs-check`
