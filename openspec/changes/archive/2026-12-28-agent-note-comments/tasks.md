## 1. Agent tools

- [x] 1.1 Add `list_note_comments` (note or every note, status, paging, kept-away and reach checks, untrusted passage and bodies, encrypted anchor). Verified by `TestListNoteComments*` in `go test ./internal/agenttools`.
- [x] 1.2 Add `reply_to_note_thread` (`note_id`, `parent_id` of the same note, `body`). Verified by `TestReplyToNoteThread` in `go test ./internal/agenttools`.
- [x] 1.3 Add `resolve_note_threads`; put both write tools in the agent-account ceiling and the workspace-token list, and out of the in-app assistant. Verified by `TestResolveNoteThreads` in `go test ./internal/agenttools` and `go test ./internal/assistant`.
- [x] 1.4 Update tool lists, goldens, the v1 surface and the disclosure map. Verified by `go test ./internal/agenttools ./internal/mcp ./internal/httpapi`.

## 2. Webhooks

- [x] 2.1 `data.note` for a note comment's event and a project filter through the note. Verified by `TestNoteCommentEvents` in `go test ./internal/webhook`.

## 3. Reach and size

- [x] 3.0 Place a note comment in its note's workspace for workspace-limited requests (D7) and cap a thread at 50 comments (D8). Verified by `TestReachPlacesNoteComments` in `go test ./internal/sync` and `TestListNoteCommentsLongThread` in `go test ./internal/agenttools`.

## 4. Docs and checks

- [x] 4.1 Document the tools in `docs/mcp.md` and the payload in `docs/webhooks.md`; changelog fragment; `make docs` and `make docs-check`.
- [x] 4.2 Run `make check` and `openspec validate agent-note-comments --strict`.
