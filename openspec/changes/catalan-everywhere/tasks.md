## 1. Surfaces

- [x] 1.1 The 17 email templates `internal/mail/templates/*.ca.txt`, and `ca` in the digest's weekday, month and word tables. Verify `go test ./internal/mail/` with `testdata/digest.ca.golden`.
- [x] 1.2 The Catalan row of `internal/channels/messages.go`. Verify `go test ./internal/channels/`.
- [x] 1.3 `extension/_locales/ca/messages.json`. Verify `cd extension && npm test`.
- [x] 1.4 Android `values-ca/strings.xml`; iOS `ca` in `Localizable.xcstrings` and `InfoPlist.xcstrings`, and `ca.lproj/AppShortcuts.strings` in the project. Verify `make i18n-check` and `make repo-check`.
- [x] 1.5 `obsidian/locales/ca.json`, imported in `obsidian/src/strings.ts`, and the plugin's budget at 478 KB. Verify `make obsidian`.

## 2. Promotion

- [x] 2.1 `ca` without `community: true` in `SHIPPED`, after Polski; `ca` in `mail.Languages` with units, role names and "Algú"; the tests that list languages. Verify `make i18n-check` (ca maintained) and `cd web && npx vitest run src/app/languageSettings.test.tsx`.
- [x] 2.2 `docs/translating.md` (maintainer row), `docs/language.md`, the changelog fragment and the roadmap row. Verify `make docs-check` and `make repo-check`.

## 3. Review

- [ ] 3.1 The native reviewer approves every new surface in the pull request. Verify the reviewer's approval on that pull request.
