# Tasks

## 1. Start view key

- [x] 1.1 `go.start` (`g Shift+V`) in the registry, its handler in the shell (`openStartView()`), "Go to start view" in the palette. Verify: `npx vitest run src/lib/shortcuts.test.ts src/app/goStartView.test.tsx`.

## 2. Next date in the toast

- [x] 2.1 `completeUndoable` returns `toast` with the next date when a series rolls; `completeWithUndo` and the native `complete` intent show it. Verify: `npx vitest run src/lib/undoNextDate.test.ts`.

## 3. Strings, docs and release

- [x] 3.1 Catalog entries for the new strings in every shipped language. Verify: `make i18n-check`.
- [x] 3.2 `docs/repeat-rules.md`; keyboard guide regenerated. Verify: `make docs`, `make docs-check`.
- [ ] 3.3 Changelog fragment `changelog.d/Added/start-view-key-next-date.md`; `npm test`, `npm run build` in web/.
