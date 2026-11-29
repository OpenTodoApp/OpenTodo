## 1. Server

- [x] 1.1 `oidc.FlowState.Return` and the `return` parameter on the browser link flow, checked at start and at the callback (`reauthReturn`); verified by `TestOIDCReauthReturnsToStartingPage`, `TestReauthReturn` and `TestOIDCStartKeepsReturnOnlyForBrowserLink` (anonymous and app flows ignore it) (`go test ./internal/httpapi`)
- [x] 1.2 Freshness unchanged: a stale unlinked identity still returns `error=reauth_required` to Security, and the token route asks again after the window; verified by `TestOIDCReauthReturnsToStartingPage` and `TestOIDCLinkNeedsRecentSignIn`

## 2. Web

- [x] 2.1 `reauthResume.ts` (`resumable`, `rememberForResume`, `takeResume`, `useResume`) and the dialog's provider link with `return` only while a resumable action runs (plain link otherwise and without storage); verified by `reauthResume.test.tsx` (`npm test` in web/)
- [x] 2.2 API token creation resumes in Settings → Integrations → API tokens and AI assistants; verified by `reauthResume.test.tsx` (both pages) and `npm run build` in web/

## 3. Docs

- [x] 3.1 `docs/api.md` (the `return` parameter); changelog fragment `changelog.d/Fixed/sso-reauth-resume.md`

## 4. Check

- [x] 4.1 `make openspec-validate`, `make docs`, `make docs-check`, go vet, the touched Go and vitest suites, `npm run lint` and `tsc`
