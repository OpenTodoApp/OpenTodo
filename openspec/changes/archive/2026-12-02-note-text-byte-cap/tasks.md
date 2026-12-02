## 1. Build

- [x] 1.1 Web: `textValueBytes` and `fitsTextValue` in `docfields.ts`; `withNotePairs` refuses a projection over the cap in UTF-8 bytes; `reconcileNote` publishes a merge over it as its document alone (`docAlone` republish) and `foldAppends` folds nothing over it (verified by `web/src/lib/noteTextCap.test.ts`)
- [x] 1.2 Server: `checkAppend` counts stored values in bytes (verified by `TestPendingAppendReceiptRules`)
- [x] 1.3 Docs: `docs/sync.md` (appends, note push cadence, limits); changelog fragment

## 2. Checks

- [x] 2.1 `go test ./internal/sync`; vitest on `noteTextCap`, `noteAppends`, `notes`, `noteEntity`, `projectNotes`, `richtext`, `sync`, `e2ee`; `npm run typecheck`; `npm run lint`; `make i18n-check`; `make openspec-validate`; `make docs-check`
