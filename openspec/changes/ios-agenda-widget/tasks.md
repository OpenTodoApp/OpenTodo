# Tasks

## 0. Choice

- [ ] 0.1 The maintainer chooses from `Proposals/ios-agenda-widget`; record the choice in `design.md`

## 1. Publication

- [ ] 1.1 Add `ShellWidgetAgendaItem` and the optional `agenda` to `mobile/contract/schema/widgets.json`, run `make bridge-contract`; verified by `make repo-check` and the contract fixtures
- [ ] 1.2 `shellAgenda` in `web/src/lib/shellPublish.ts`; verified by unit tests for order, the three days, midnight and day start, hidden events and disabled calendars, Calendar off, the cap, and a locked account, and by `make bundle-budget`
- [ ] 1.3 Ask for events in the background run when the device knows a calendar; verified by a test that counts requests with and without one
- [ ] 1.4 Send `agenda` only to a shell of the new contract version; verified by a test with an older shell

## 2. Widget

- [ ] 2.1 Read `agenda` in `WidgetPublication.swift`, with the rows for a moment as a pure function; verified by `OpenTodoTests` for D2's order, the medium and large row counts and the next day
- [ ] 2.2 `AgendaWidget.swift`, medium and large, light, dark and tinted, with the empty, locked and never-opened states; verified by screenshots on an iPhone simulator
- [ ] 2.3 Circles through `CompleteTaskIntent`; verified by a test that a tick hides the task in the Today and Agenda widgets
- [ ] 2.4 `opentodo://day/<date>` with an optional task in `AppModel.swift`; verified by `ShellDataTests` and by Back returning to the day on a simulator
- [ ] 2.5 VoiceOver labels: time, title, calendar event or priority; verified with the accessibility tree

## 3. Finish

- [ ] 3.1 `docs/ios-app.md`, strings in every language of the app, `docs/design-decisions.md` and `changelog.d/Added/ios-agenda-widget.md`; verified by `make docs-check`
- [ ] 3.2 Delete `web/src/proposals/ios-agenda-widget.stories.tsx` when the change is archived
- [ ] 3.3 `npm test` and `npm run build` in `web/`, `make ios`, then `make check`
