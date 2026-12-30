## 1. Contract and web

- [x] 1.1 `ShellSearchQuery`, `ShellSearchResults`, `ShellSearchPlace`, view `search`, capability `search`; `make bridge-contract` — `make repo-check`
- [x] 1.2 `searchView` matches and builds rows and places; `ShellChannelHost` serves it — `npx vitest run src/app/surfaces`
- [x] 1.3 Fixture `search.json` — `npx vitest run src/lib/shellBridge.fixture.test.ts`

## 2. iOS

- [x] 2.1 Search opens the native screen, rows as in a native list, places open their list, Search and commands opens the web bar; the shell lists `search` — `SearchScreenTests` on the fixtures
- [x] 2.2 Build and tests on a Mac, screenshots on iPhone, light and dark

## 3. Records

- [x] 3.1 Decision in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/native-search.md`
- [ ] 3.2 Android follow-up (named in the pull request)
