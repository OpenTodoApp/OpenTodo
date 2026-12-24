# Tasks

## 1. Web app

- [x] 1.1 Register `list.date` (`t`) and `list.move` (`Shift+M`) in `web/src/lib/shortcuts.ts`, with overrides where a scoped `t` already exists. Verify: `npx vitest run src/lib/shortcuts.test.ts`.
- [x] 1.2 Handlers in `useListShortcuts.ts` and `useListKeys.ts`; hints on Pick a date… and Move to project. Verify: a test pressing `t` and `Shift+M` on a selected row and on ticked rows; `npm test`, `npm run build` in web/.

## 2. Docs and release

- [x] 2.1 `make docs` regenerates `docs/keyboard.md`; `make docs-check`.
- [x] 2.2 Changelog fragment `changelog.d/Added/date-and-move-keys.md`.
