## 1. Contract and web

- [x] 1.1 `ShellDayPicker`, `ShellTaskSheet.dayPicker`, capability `day-picker`; `make bridge-contract` — `make repo-check`
- [x] 1.2 `taskSheetView` adds `dayPicker` for a shell that lists `day-picker` — `npx vitest run src/app/surfaces`
- [x] 1.3 Fixture `task-sheet-day-picker.json` — `npx vitest run src/lib/shellBridge.fixture.test.ts`

## 2. iOS

- [x] 2.1 Choose… opens the calendar in the quick sheet, a day sends `reschedule`, More options sends `more`; the shell lists `day-picker` — `TaskSheetTests` on the fixture
- [x] 2.2 Build and tests on a Mac, screenshots on iPhone, light and dark

## 3. Records

- [x] 3.1 Decision in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/native-day-picker.md`
- [ ] 3.2 Android follow-up (named in the pull request)
