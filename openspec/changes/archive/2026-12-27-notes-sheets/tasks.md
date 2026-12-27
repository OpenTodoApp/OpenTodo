# Tasks

## 1. Proposal

- [x] 1.1 Three prototypes for the maintainer and the choice in `docs/design-decisions.md`; verify `make docs-check`

## 2. The wall

- [x] 2.1 `web/src/lib/noteSheet.ts`: a note's picture and start, never cut inside a drawing (The Sheets); verify `npx vitest run src/lib/noteSheet.test.ts`
- [x] 2.2 The sheet, the wall and the heads Today and From your notes (The Sheets); verify `npx vitest run src/app/notes`
- [x] 2.3 Projects over the wall as the `in:` chip (Projects over the Sheets); verify `npx vitest run src/app/notes/notesPage.test.tsx`
- [x] 2.4 Sheets | List | Stream | Graph, `v`, the kept mode and the addresses (Notes open in the mode kept, else the Sheets); verify `npx vitest run src/app/router.test.ts src/app/notes`

## 3. The open note

- [x] 3.1 One sheet with the title, the wide pictures and the outline's marks, daily notes too (Note page, Outline of a note); verify `npx vitest run src/app/notes src/app/editor`
- [x] 3.2 The bar at the foot, above the keyboard on a phone (One toolbar on a note page); verify the same
- [x] 3.3 Details as a panel at every width, Pin in the header (Note details, Pinning notes); verify the same

## 4. API, CLI and MCP

- [x] 4.1 `PUT` and `DELETE /api/v1/notes/{id}/pin` and `pinned` on a note (Notes in the API); verify `go test ./internal/httpapi` with the route matrix
- [x] 4.2 `ot notes pin`, `unpin` and `--pinned` (Notes in the CLI); verify `go test ./internal/cli`
- [x] 4.3 `pinned`, `template` and `shelved` in the note tools (Notes for AI agents: reads); verify `go test ./internal/agenttools ./internal/mcp ./internal/assistant`

## 5. Close

- [x] 5.1 Stories of a sheet, the wall and the projects; words in every language; verify `make ui-lint` and `make i18n-check`
- [x] 5.2 Guides, `docs/api.md`, `docs/cli.md`, `docs/mcp.md`, their pictures and the changelog; verify `make docs` and `make docs-check`
- [x] 5.3 Independent design review of the screens at 1280 and 390 px, light and dark; its findings fixed
- [x] 5.4 Security review of the diff, with a "Security" section in the pull request; `make check`; `make bundle-budget`; archive
