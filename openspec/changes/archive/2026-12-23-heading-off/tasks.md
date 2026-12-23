# Tasks

## 1. Web app

- [x] 1.1 `toggleHeading` and the `paragraph` (Normal text) command in `web/src/app/editorCommands.ts`; icon `pilcrow` in `web/src/ui/icons/names.json` (`node scripts/icons-sync.mjs`); "Normal text" in `web/src/locales/`. Verify: `npx vitest run src/app/editorHeadingToggle.test.ts`, `make i18n-check`.

## 2. Docs and release

- [x] 2.1 `docs/formatting-row.md` (`docs/formatting.md` is at the 600-word limit). Verify: `make docs-check`.
- [x] 2.2 Changelog fragment `changelog.d/Changed/heading-off.md`.
