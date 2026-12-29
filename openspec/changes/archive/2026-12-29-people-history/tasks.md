# Tasks

- [x] 1.1 The entity in the schema, encryption, export and import. Verify: `go test ./internal/sync ./internal/importer ./internal/httpapi`.
- [x] 1.2 The rules, with shared cases, and merging. Verify: `go test ./internal/persons` and `npx vitest run src/lib/personHistory src/lib/peopleMerge`.
- [x] 1.3 The history on a person's page and the question after a meeting. Verify: `npx vitest run src/app/people src/lib/personMeetings`.
- [x] 1.4 API, `ot people heard` and `show`, `note_in_touch`, `get_person`. Verify: `go test ./internal/agenttools ./internal/httpapi ./internal/cli`.
- [x] 1.5 Docs, translations, changelog, shots at 1280 and 390 px. Verify: `make docs-check i18n-check`.
- [x] 1.6 Security review of the diff.
- [ ] 1.7 CI green.
