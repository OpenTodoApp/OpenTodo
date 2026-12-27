# Tasks

## 1. Server

- [x] 1.1 `askAgain` drops `stream_options` after a 400 naming it (`noUsage`); `chatError` adds the refused parameter's name (`paramName`) (`go test ./internal/assistant -run TestChatStreamOptionsRefused`).

## 2. Device and Settings

- [x] 2.1 The on-device Chat Completions provider mirrors 1.1 (vitest `assistantDevice/providers.test.ts`).
- [x] 2.2 Test connection shows `HTTP <status>` beside the code (`AssistantSettings.tsx`).
