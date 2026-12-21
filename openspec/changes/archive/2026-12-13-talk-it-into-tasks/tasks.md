## 1. Rename

- [x] 1.1 The palette entry reads "Talk it into tasks", with "talk" and "ramble" among its keywords (`web/src/app/palette/registry.ts`); `npx vitest run src/app/palette/registry.test.tsx src/app/assistantRamble.test.tsx` in `web/`
- [x] 1.2 The locale catalogs carry the new message with their existing wording; `node scripts/i18n/extract.mjs --write` and `make i18n-check`
- [x] 1.3 `docs/assistant-capture.md` and `docs/quick-add.md` use the new name; `make docs` and `make docs-check`
- [x] 1.4 Changelog fragment `changelog.d/Changed/talk-it-into-tasks.md`
