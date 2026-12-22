## 1. Setting and parsing

- [x] 1.1 `keepDates` in the quick-add settings and the parse context; the due chip's words stay in the title. Verify: `cd web && npx vitest run src/lib/nlp/quickadd.test.ts` "Keep dates in the title".
- [x] 1.2 Settings → Capture → Quick add shows the switch while parsing is on. Verify: `make shots` of settings/capture.

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Added/quick-add-keep-dates.md`, quick-add settings guide. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `cd web && npm test`.
