## 1. Proposal

- [x] 1.1 Proposal stories `web/src/proposals/calm-precise-desktop.stories.tsx` (Today, Project, Task beside the list, Reminder line); verify with `make proposal-shots NAME=calm-precise-desktop` at 1280 and 390 px, light and dark
- [x] 1.2 Rows in `docs/design-decisions.md` for D2's choices; verify `make docs-check`

## 2. Rows and headers

- [ ] 2.1 One-line rows from 40 rem and the time in the When slot (`task-list-presentation` One row anatomy, Time column); verify with the row tests (`npm test -- TaskRow`) and `make shots SCREENS=today,inbox,project,upcoming`
- [ ] 2.2 Quiet group headers (Group headers); verify `npm test -- GroupHeader` and the shots above
- [ ] 2.3 The compact header on Today and Upcoming from 768 px, the briefing as one line (Page template); verify `make shots SCREENS=today,upcoming` at 1280 and 390 px

## 3. Shell

- [ ] 3.1 Search field with ⌘K and New task in the sidebar (Sidebar structure); verify `npm test -- Sidebar` and `make shots SCREENS=inbox`
- [ ] 3.2 Reminders in the list's footer line with D and H (Notices are toasts); verify a unit test that a fired reminder renders in the footer and `H` snoozes it
- [ ] 3.3 `task_open` empty means `panel`; the docked panel's facts column (Task opening preference, Task panel layout); verify `npm test -- taskOpen` and `make shots SCREENS=inbox:task-detail`

## 4. Close

- [ ] 4.1 `make check`, `make ui-lint`, before/after shots in each pull request; `openspec validate --all --strict`
