## 1. Password change and reset

- [ ] 1.1 `ChangePassword` revokes the account's live OAuth grants, deletes their access tokens and forgets remembered browsers in its transaction; `password.changed` carries the number of grants revoked; verified by `go test ./internal/auth -run TestChangePasswordEndsGrantsAndTrustedDevices` (current session kept, other sessions gone, personal token and app password kept)
- [ ] 1.2 `ResetPassword` revokes the OAuth grants and their access tokens; verified by `go test ./internal/auth -run TestResetPasswordEndsGrants`
- [ ] 1.3 End to end over HTTP: after `POST /api/v1/me/password`, the grant's access token gets 401, its refresh token `invalid_grant`, `GET /api/v1/me/oauth-grants` no longer lists it, and a remembered browser is asked for the second step; verified by `go test ./internal/httpapi -run TestPasswordChangeEndsConnectedApps`

## 2. Agent deactivation

- [ ] 2.1 Migration `internal/store/migrations/00NN_deactivated_by.sql`: `ALTER TABLE user_status ADD COLUMN deactivated_by TEXT`; verified by a `deactivated_by_migration_test.go` in `internal/store` (`go test ./internal/store`)
- [ ] 2.2 Every path that deactivates sets it (user administration, the cascade from the human, `DisableAgent`); reactivation clears it; verified by `go test ./internal/auth -run TestDeactivatedBy`
- [ ] 2.3 `ReactivateAgent` refuses with `ErrForbidden` when an administrator deactivated the agent (or no actor is recorded) and the caller is a plain member; `POST /api/v1/users/{id}/reactivate` still works for the owner and admins; verified by `go test ./internal/auth -run TestReactivateAgentAfterAdmin` and `go test ./internal/httpapi -run TestAgentReactivateForbidden` (403 `forbidden`, 401 anonymous)
- [ ] 2.4 The agent list JSON carries `deactivatedByAdmin`; the agent accounts panel shows "Deactivated by an administrator" instead of Reactivate; strings in every catalog; verified by `npm test` and `npm run build` in web/, `make i18n-check`, and shots at 1280 and 390 px in light and dark (`make shots`)
- [ ] 2.5 The open change `agent-accounts`: its "Disabling an agent account revokes active access" scenario says "until the owner reactivates it, or an administrator when an administrator deactivated it"; verified by `openspec validate agent-accounts --strict`
- [ ] 2.6 `go test ./...`

## 3. Docs and changelog

- [ ] 3.1 What a password change ends (Settings → Security docs, `docs/security/threat-model.md` if it lists it), the agent accounts docs; verified by `make docs && make docs-check`
- [ ] 3.2 Changelog fragment `changelog.d/Security/credential-lifecycle.md`; verified by `make repo-check`
- [ ] 3.3 `openspec validate credential-lifecycle --strict` and `make check`
