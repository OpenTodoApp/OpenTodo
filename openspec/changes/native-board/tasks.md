## 1. Contract and web

- [x] 1.1 `ShellListView.board`, capability `board-native`; `make bridge-contract` — `make repo-check`
- [x] 1.2 `boardGroups` turns the board's columns into the view's sections; `useListView` sends them to a shell that lists `board-native`, and `navigated` says the board is a list; List in the layouts — `npx vitest run src/app/surfaces/listView.test.tsx`
- [x] 1.3 Fixture `list-board-native.json` — `npx vitest run src/lib/shellBridge.fixture.test.ts`

## 2. iOS

- [x] 2.1 `BoardColumns` draws the columns side by side with their cards; the shell lists `board-native` — `ListScreenTests` shots, `FrameTests`
- [x] 2.2 Build and tests on a Mac, screenshots on iPhone, light and dark
- [x] 2.3 A card dragged onto another column of sections moves there — `listView.test.tsx`, walkthrough `board-moved`

## 3. Records

- [x] 3.1 Decision in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/native-board.md`
- [ ] 3.2 Follow-ups named in the pull request: order inside a column, Android
