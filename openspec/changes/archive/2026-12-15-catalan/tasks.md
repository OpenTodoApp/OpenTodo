## 1. Catalog and listing

- [x] 1.1 `web/src/locales/ca.json` with every message of `messages.json`, plurals with `one` and `other`. Verify `make i18n-check` passes (ca 100 %, community).
- [x] 1.2 `{ code: 'ca', name: 'Català', community: true }` in `SHIPPED`, and the parser-only Catalan name removed; update the tests that list the shipped languages. Verify `cd web && npx vitest run src/lib/i18n src/app/languageSettings.test.tsx src/lib/settingsCopy.test.ts src/lib/dates.weekday.test.ts`.

## 2. Small surfaces

- [x] 2.1 Catalan texts in the service worker table (`web/src/push-sw.js`) and the browser-too-old notice (`web/public/browser-check.js`). Verify `npx vitest run src/lib/pushWorker.test.ts src/lib/browserCheck.test.ts`.
- [x] 2.2 Catalan weekday names for note-template placeholders in `web/src/lib/noteTemplateFill.ts` and `internal/templatelib/placeholders.go`, with a Catalan row in the shared vectors, and Catalan quotes in `web/src/lib/editorTypography.ts`. Verify `npx vitest run src/lib/noteTemplates.test.ts src/lib/editorTypography.test.ts` and `go test ./internal/templatelib/`.

## 3. Quick add

- [x] 3.1 Add the typed Catalan vocabulary and register it in the web and Go bundles. Verify `npx vitest run src/lib/nlp`.
- [x] 3.2 Add shared Catalan vectors and regenerate the Go and importer vocabulary JSON. Verify `go test ./internal/quickadd ./internal/importer`.

## 4. Documentation and release

- [x] 4.1 `docs/translating.md` (languages, the register and the maintainer row), `docs/language.md`, `docs/quick-add.md` and the 0.21 row in `ROADMAP.md`. Verify `make docs-check`.
- [x] 4.2 Changelog fragment `changelog.d/Added/catalan.md`. Verify `make repo-check`.
- [x] 4.3 `make openspec-validate`, `cd web && npm test && npm run build`, `make bundle-budget`. Verify all pass.

## 5. Review

- [x] 5.1 A native speaker reviews the catalog and the vocabulary and is named in the maintainer table. Verify the row in `docs/translating.md`.
