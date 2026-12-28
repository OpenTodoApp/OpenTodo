# Tasks

## 1. Proposal

- [x] 1.1 Stories `web/src/proposals/supporting-member.stories.tsx`; verify the accessibility gate and the maintainer's choice of the stamp and the four decorations
- [ ] 1.2 The maintainer's yes to the words of the letter, in English and Italian; verify the approved text is the one in the code
- [ ] 1.3 The choice in `docs/design-decisions.md`; verify `make docs-check`

## 2. Server

- [x] 2.1 `user_prefs.supporter` and `supporter_look` in the schema; verify `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then `go test ./internal/sync`
- [x] 2.2 `internal/supporter`: the account code, and parsing and checking a key against a list of public keys, with test vectors; verify `go test ./internal/supporter` with a wrong signature, another account's key, an unknown version, a bad payload, padding or trailing bytes, and a key over 512 characters, plus a fuzz test
- [x] 2.2a The check on every write, in `internal/sync`; verify `go test ./internal/sync -run TestSupporter`: a forged key and another account's are refused through sync, REST and an import, an empty value passes, and a stored key survives a change of public key
- [x] 2.3 `PUT /api/v1/supporter` with its policy and the demo refusal; verify `go test ./internal/httpapi -run TestSupporter` with a case for each error of the table, and the route matrix
- [x] 2.4 `docs/api.md` and `docs/sync.md`; verify `make docs-check` and `go test ./...`

## 3. Web

- [ ] 3.1 The stamps, the postmark and the choices in `web/src/app/supporter/`; verify `npx vitest run src/app/supporter`
- [ ] 3.2 The support card of About, for a member, for others and in a native shell; verify `npx vitest run src/app/supporter/about.test.tsx`
- [ ] 3.3 The arrival with its letter, from a pasted key and from the address; verify a test that closing the envelope stores nothing and that the fragment leaves the address
- [ ] 3.4 The album, the postcard and its PNG; verify their tests and a saved picture opened by hand
- [ ] 3.5 The stamp in the account row and the postmark in Today; verify `node scripts/e2e-layout.mjs` and `make shots` at 1280 and 390 px, light and dark
- [x] 3.5a Supporter badge, off by default, on the setup's last step and in Settings; verify the "nothing by itself" tests and a browser run that records every request
- [ ] 3.6 Words in every language and stories; verify `make ui-lint`, `npm test`, `npm run build` and `make bundle-budget`

## 4. The supporter service

- [x] 4.0 `cmd/opentodo-supporter` and `internal/supporterd`; verify `go test -race ./internal/supporterd ./cmd/opentodo-supporter`: sign-in attacks, reused and expired links, bursts, unreachable platforms, the same answer for every address; and the page by hand in a browser at 1280 and 390 px, light and dark
- [ ] 4.1 A second independent review of the service, its findings fixed
- [ ] 4.1a Before it goes live: Buy Me a Coffee's terms read in full, the contracts with the host and the mail sender, the record of processing, and the privacy page of the website; verify each with the maintainer
- [ ] 4.1b The public key of the real service in `internal/supporter/public-keys.json`, before the release
- [ ] 4.2 Support OpenTodo opens it; verify the whole way with a real payment on each platform

## 5. Close

- [ ] 5.1 A page for people in `docs/`, `changelog.d/Added/supporting-member.md`; verify `make docs` and `make docs-check`
- [ ] 5.2 Security review of the diff, with a "Security" section in the pull request; `make check`; `openspec validate --all --strict`; delete the proposal stories; archive
