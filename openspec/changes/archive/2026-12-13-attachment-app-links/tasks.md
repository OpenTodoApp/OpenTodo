# Tasks

- [x] 1.1 Server: attachment `url` accepts an app link; REST default name after the scheme (D1, D3). `go test ./internal/sync -run Attachment`, `go test ./internal/httpapi -run TestAttachmentCreateOverAPI`.
- [x] 1.2 Web: `parseAttachmentLink`, Add a link…, `openAttachment` through `openAppLink`, `firstLinkOf`, the list's meta (D2, D3). `npx vitest run src/lib/attachments.test.ts src/lib/attachmentOpen.test.ts src/app/task-detail`.
- [x] 1.3 Docs (`docs/app-links.md`, `docs/attachments.md`), changelog, ROADMAP row, archive, `make docs`.
