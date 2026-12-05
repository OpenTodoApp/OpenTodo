## 1. Build

- [x] 1.1 Web: `projectionFits` and `docCap` in `ops.ts`, passed to `reconcileNote`, `foldAppends` and `withNotePairs`; `republishNotes` never throws for size (verified by `web/src/lib/longNote.test.ts`, the two encrypted cases and "a merge too large to publish")
- [x] 1.2 Web: `withNotePairs` saves an edit that does not make an oversized note longer as its document alone (verified by `longNote.test.ts`, "saves shortening")
- [x] 1.3 Server: `ReasonNoteAhead` in strict batches, 409 `note_ahead` in REST, the MCP tool error (verified by `TestReplacementRefusedWhileTheDocumentIsAhead`, `TestNoteReplacementRefusedWhileTheDocumentIsAhead`)
- [x] 1.4 Docs: `docs/sync.md`, `docs/api.md`, `docs/mcp.md`, `docs/cli.md`, `docs/openapi.json`; changelog fragment

## 2. Checks

- [x] 2.1 `go test ./internal/sync ./internal/httpapi ./internal/agenttools ./internal/cli`; vitest one file at a time on `longNote`, `noteTextCap`, `noteAppends`, `e2ee`, `ops`, `sync`, `notes`, `noteEntity`, `projectNotes`, `richtext`, `dailyNotes`; `npm run typecheck`; `npm run lint`; `make i18n-check`; `make openspec-validate`; `make docs-check`
