## 1. Server

- [x] 1.1 `RequestEmailChange` lets a managed account request a link to its own unconfirmed address and still refuses any other; `ConfirmEmailChange` refuses a managed account's link for another address; verified by `TestSSOAccountConfirmsAddressAndGetsInvitation` (`go test ./internal/httpapi`), `TestChangeEmailNowAndSSOOnly` and `TestConfirmEmailChangeRefusedOnceManaged` (`go test ./internal/auth`)
- [x] 1.2 `InviteMember` answers `InviteAddressed` for a placeholder that now names an account, keeping its dates, and the pending list looks the same as for an address without an account (open or expired, asked again); verified by `TestMemberInvitationPlaceholderAddressed` and `TestMemberInvitationAddressedLooksLikePlaceholder` (`go test ./internal/auth`)
- [x] 1.3 The add route announces `InviteAddressed` in the app and by email, and a later refresh does not; verified by `TestSSOAccountConfirmsAddressAndGetsInvitation`

## 2. Web

- [x] 2.1 The Profile card offers **Send a confirmation link** for an unconfirmed managed address and still no **Change email**; verified by `src/app/accountSettings.test.tsx` (`npm test`)

## 3. Docs

- [x] 3.1 `docs/self-hosting/sso.md`: how an account from the switch confirms its address; changelog fragment

## 4. Check

- [x] 4.1 `go vet`, the touched Go packages' tests, the web tests, `make openspec-validate`, `make docs-check`
