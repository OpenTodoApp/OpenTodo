## 1. Server

- [x] 1.1 Provider registry, per-provider auth, `Filter.Validate(provider)`, `CheckToken`, `api.post`, cursor paging (`go test ./internal/issues -run 'TestProviderRegistry|TestCursors'`)
- [x] 1.2 Gitea/Forgejo and Jira clients (`go test ./internal/issues -run 'TestGitea|TestJira'`)
- [x] 1.3 Linear and Trello clients (`go test ./internal/issues -run 'TestLinear|TestTrello'`)
- [x] 1.4 Redmine, OpenProject and Nextcloud Deck clients (`go test ./internal/issues -run 'TestRedmine|TestDeck'`)
- [x] 1.5 Azure DevOps and ClickUp clients (`go test ./internal/issues -run 'TestAzure|TestClickUp'`)
- [x] 1.6 HTTP checks per provider: fixed hosts, two-part tokens, repository shapes, no labels (`go test ./internal/httpapi -run TestIssueConnectionValidation`)

## 2. Web

- [x] 2.1 Service list, host only where asked, token shape, places and labels per provider (`npx vitest run src/app/issuesSettings.test.tsx`)
- [x] 2.2 Ten new strings in every catalog (`make i18n-check`)

## 3. Docs and checks

- [x] 3.1 `docs/issue-import.md`, `docs/api.md`, CLI schema, changelog fragment (`make docs`, `make docs-check`)
- [x] 3.2 Shots of the editor at 1280 and 390 px, light and dark; `make check`
