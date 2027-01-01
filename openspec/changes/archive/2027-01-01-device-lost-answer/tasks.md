## 1. Tests first

- [x] 1.1 A lost answer to a refresh, a lost answer to the first poll (one grant, the device listed once), a copied refresh token in four orders, the end after two exchanges and after five minutes (and tokens shortly before it), the device code after the first use of the access token, after Settings, after signing out everywhere and after a password change, an exchange whose access token was never attached, a row without a successor, and two refreshes with one token at the same moment. Verify: the new tests fail on the unchanged code: `go test ./internal/httpapi -run 'TestLostAnswer'`.

## 2. Server

- [x] 2.1 The column `device_sign_in_refresh_used.successor` and the store steps that answer a lost answer again, for a refresh and for the first poll, read inside one transaction (D1, D2). Verify: `go test ./internal/store ./internal/mcpoauth`.
- [x] 2.2 The token route answers an exchanged refresh token and a repeated device code under D1, keeps today's message for a reuse between lookup and rotation, runs one refresh at a time, and finishes an exchange whose device hangs up (D2, D6). Verify: `go test ./internal/httpapi -run 'Device|LostAnswer'` and `go test -race -count=3 ./internal/httpapi ./internal/mcpoauth -run Device`.
- [x] 2.3 A busy sign-in answers `slow_down`, a collected one is outside the bounds of 20 and 500 (D3). Verify: `go test ./internal/httpapi -run 'TestDevicePoll|TestDeviceConcurrentPolls|TestDeviceBounds'`.
- [x] 2.4 The tests that describe the old behaviour say why they changed: `TestDevicePollStates`, `TestDeviceApprovalCollectedAfterExpiry`, `TestDeviceConcurrentPolls`, `TestDeviceTokenErrors`, `TestDeviceAuditEvents`. Verify: `go test ./internal/httpapi`.

## 3. Docs and release

- [x] 3.1 `docs/api.md`, `docs/build-a-client.md` (saving the token, and a lost answer), `SECURITY.md` and `docs/security/threat-model.md` where they describe rotation. Verify: `make docs && make docs-check`.
- [x] 3.2 Changelog fragment `changelog.d/Changed/device-lost-answer.md`. Verify: `make repo-check`.
- [x] 3.3 `openspec validate device-lost-answer --strict`, `go vet ./...`, `go test ./...` and `make check`.
