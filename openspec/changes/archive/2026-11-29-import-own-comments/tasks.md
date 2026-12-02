## 1. Importer

- [x] 1.1 Read `comments` as rows of the own export (title "Comment: <task>"), before attachments (`go test ./internal/importer -run TestOwnExportReadsAllEntities`)
- [x] 1.2 Import the importing account's comments with ids, thread, times and own reactions; skip and count other people's; the preview note "N comments imported, M by other people not imported" (`go test ./internal/importer -run TestOwnExportComments`)
- [x] 1.3 Replies whose parent is not imported become top-level; a comment on an unknown task is a row error (`go test ./internal/importer -run TestOwnExportComments`)
- [x] 1.4 Re-import skips comments by id with no duplicates; past 5,000 comments the rest are skipped with a note (`go test ./internal/importer -run 'TestOwnExportCommentsReimport|TestOwnExportCommentCap'`)
- [x] 1.5 Guest replies only with the account's page; attachments keep `comment_id` when their comment is imported (`go test ./internal/importer -run 'TestOwnExportGuestReplies|TestOwnExportComments'`)
- [x] 1.6 Released exports and existing tests updated (`go test ./internal/importer/... ./internal/sync/...`, `go vet ./internal/importer/...`)

## 2. Docs

- [x] 2.1 `docs/import.md` describes the comments an own export brings back; changelog fragment (`make docs`, `make docs-check`, `make openspec-validate`)
