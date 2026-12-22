## 1. Preference and UI

- [x] 1.1 `unlinkedMentionsOn` reads only `"on"` as on; empty, `"off"` and unknown values read as off and are kept (vitest `src/lib/userPrefs.test.ts` "unlinked_mentions")
- [x] 1.2 Settings → Features switch starts off and turns the line and scan on and off; Linked references stay (vitest `src/app/FeaturesSettings.test.tsx`, `src/app/unlinkedMentions.test.tsx`)

## 2. Docs and spec

- [x] 2.1 `docs/note-links.md`, `docs/settings-features.md`, OpenSpec delta, `changelog.d/Changed/unlinked-mentions-off-by-default.md`; i18n extraction (`node scripts/i18n/extract.mjs --write`) changes no string

## 3. Check

- [ ] 3.1 `npx vitest run src/lib/userPrefs.test.ts src/app/unlinkedMentions.test.tsx src/app/FeaturesSettings.test.tsx`, `npm run typecheck`, `npm run lint`, `make i18n-check`, `make docs-check`, `make openspec-validate`, `go test ./internal/sync -run TestGeneratedOpSchema`
