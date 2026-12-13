## 1. Server

- [x] 1.1 `refuseLimited` sets `Retry-After` from the limiter's window; the sign-in and quick-add parse limits use it (`go test ./internal/httpapi -run 'TestLoginRateLimitRecordsOneEvent|TestQuickAddParseRateLimit'`)

## 2. Docs

- [x] 2.1 `docs/api.md` names the header on both limits; `docs/build-a-client.md` drops the open question (`make docs-check`)
