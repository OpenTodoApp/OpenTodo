## 1. Proposal

- [x] 1.1 Proposal stories `web/src/proposals/calm-precise-desktop.stories.tsx` (Today, Project, Task beside the list, Reminder line); verify with `make proposal-shots NAME=calm-precise-desktop` at 1280 and 390 px, light and dark
- [x] 1.2 Rows in `docs/design-decisions.md` for D2's choices; verify `make docs-check`

## 2. Rows and headers

- [x] 2.1 One-line rows from 40 rem and the time in the When slot (`task-list-presentation` One row anatomy, Time column); verify with the row tests (`npm test -- TaskRow`) and `make shots SCREENS=today,inbox,project,upcoming`
- [x] 2.2 Quiet group headers (Group headers); verify `npm test -- GroupHeader` and the shots above
- [x] 2.3 The compact header on Today and Upcoming from 768 px, the briefing as one line (Page template); verify `make shots SCREENS=today,upcoming` at 1280 and 390 px

## 3. Shell

- [x] 3.1 Search field with ⌘K and New task in the sidebar (Sidebar structure); verify `npm test -- Sidebar` and `make shots SCREENS=inbox`
- [x] 3.2 Reminders in a line at the foot of the column with D and H (Notices are toasts); verify `npx vitest run src/app/reminderLine.test.tsx`
- [x] 3.3 `task_open` empty means `panel`; the docked panel's facts column (Task opening preference, Task panel layout); verify `npx vitest run src/app/sidePanel.test.tsx` and `make shots SCREENS=inbox:task-detail`

## 4. Close

- [ ] 4.1 `make check`, `make ui-lint`, before/after shots in each pull request; `openspec validate --all --strict`
