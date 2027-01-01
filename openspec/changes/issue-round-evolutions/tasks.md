## 1. Projects and boards

- [x] 1.1 Group a project with its sub-projects by project, in sidebar order, offered only while sub-projects are included. Verify: `npx vitest run src/lib/listGroups.test.ts src/lib/listDisplay.test.ts`.
- [x] 1.2 Drag a board column by its heading to a new place among the sections. Verify: `npx vitest run src/lib/sections.test.ts src/app/boardColumnDrag.test.ts`.

## 2. Themes

- [x] 2.1 A theme's default bar is its canvas. Verify: `npx vitest run src/lib/theme`.

## 3. Rules and routines

- [x] 3.1 Status Won't do in rules, routines and on-drop rules, server and device. Verify: `go test ./internal/rules -run 'WontDo|PlanFixture'` and `npx vitest run src/lib/rules`.

## 4. Habits

- [x] 4.1 A habit logged part-way moves to its next reminder time on the calendar. Verify: `npx vitest run src/lib/habitCalendar.test.ts`.

## 5. Notes

- [x] 5.1 Small, Medium or Full width for a note's image. Verify: `npx vitest run src/lib/richtextBlocks.test.ts`.

## 6. Phone

- [x] 6.1 Search as a place of the tab bar. Verify: `npx vitest run src/lib/tabBar.test.ts src/app/TabBar.test.tsx`.
- [x] 6.2 The list's keys on a task page. Verify: `npx vitest run src/app/taskPage.test.tsx src/lib/shortcuts`.
- [x] 6.3 Link an existing task from a person's page, With in a task's Add. Verify: `npx vitest run src/app/people/people.test.tsx src/app/people/taskPeople.test.tsx`.
- [x] 6.4 Turn a task with subtasks into a project. Verify: `npx vitest run src/lib/undoActions.test.ts`.
- [x] 6.5 Number totals on a phone. Verify: `npx vitest run src/app/fieldsList.test.tsx`.

## 7. Import

- [x] 7.1 Todoist rules keep their time, start and every!. Verify: `go test ./internal/importer -run Todoist`.

## 8. Sections from the keyboard

- [x] 8.1 `#Project/Section` in quick add, web and Go. Verify: `npx vitest run src/lib/nlp/section.test.ts` and `go test ./internal/quickadd -run TestProjectSectionToken`.
- [x] 8.2 Shift+U focuses the selected task's section heading. Verify: `npx vitest run src/lib/shortcuts`.
