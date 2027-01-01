# Tasks

## 1. Data

- [x] 1.1 `minimal` in `EnergyLevels` and `energy_own` (string, `Content: true`) in `user_prefs`; regenerate the schema; verify `go test ./internal/sync ./internal/e2ee` and the web content-field coverage test
- [x] 1.2 REST, agent tools, routines, CalDAV, vault, CSV import and CLI accept and return `minimal`; verify their packages' tests

## 2. Entry and display

- [x] 2.1 Both quick-add parsers read `~minimal` and the own name (fixed levels first, ciphertext never); verify the shared vectors and `TestQuickAddParseOwnEnergy`
- [x] 2.2 The filter's `energy: minimal` in both parsers, and its condition with the own name; verify the filter tests
- [x] 2.3 One more level on Settings → Features, and the level in the energy choice, the row menu, the suggestions, the bulk menu, the condition editor and routines; verify `howYouWork.test.tsx`, `energy.test.tsx`, `suggest.test.ts`, and shots at 1280 and 390 px in light and dark
- [x] 2.4 The Obsidian plugin reads and shows `minimal`; verify `make test-obsidian`
- [x] 2.5 Strings in every catalogue; verify `make i18n-check`

## 3. Documentation and release

- [x] 3.1 Guides and references that name the levels; verify `make docs` and `make docs-check`
- [x] 3.2 Changelog fragment `changelog.d/Added/own-energy-level.md`
- [x] 3.3 Security review of the diff
