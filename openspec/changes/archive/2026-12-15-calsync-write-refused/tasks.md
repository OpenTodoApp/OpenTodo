## 1. Refused write

- [x] 1.1 A `403` or `405` to a task's `PUT` or `DELETE` stops the connection with `write_refused` in `reconnect`; a new password resumes it (`go test ./internal/calsync -run TestRefusedWriteAsksToReconnect`)
- [x] 1.2 The card words `write_refused` and offers Reconnect (vitest `src/app/calendarSyncSettings.test.tsx`)
- [x] 1.3 Guide and API reference name the reason and the write access (`make docs-check`)

## 2. Check

- [x] 2.1 `go test ./internal/calsync/...`, `npm test` in web/, `make openspec-validate`, `make docs-check`
