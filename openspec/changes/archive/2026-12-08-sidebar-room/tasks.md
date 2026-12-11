# Tasks

## 1. Add task in the header

- [x] 1.1 `SidebarHeader` gets `onAdd`, `addLabel`, `addShortcut`: a ghost `plus` `IconButton` after Search, the same size and tone as Search, a 44 px target on touch (design D1). Verify: `npx vitest run src/ui/patterns/Sidebar.test.tsx` with a new test "Add task sits after Search at the row's end, named Add task with q"; the existing "a custom left keeps the search button and its data-palette-button" passes unchanged.
- [x] 1.2 `Sidebar.tsx` passes `onAddTask` to the header in the Tasks space from 768 px and drops the `AddTaskItem` row; `AddTaskItem` is removed or reduced to the header's mark (D1, D2). Verify: `npx vitest run src/app/addTaskButton.test.tsx`: its seven tests pass with the button found in the header, plus a new "no Add task row under the space switch"; "the phone drawer has no Add task" passes unchanged.
- [x] 1.3 Tab order workspace control → Search → Add task, and the tooltip names `q` with hints on and off (D2). Verify: a test in `addTaskButton.test.tsx` "Tab from the workspace control reaches Search, then Add task".
- [x] 1.4 Notes space: the header holds the workspace control and Search only. Verify: a test in `sidebar.test.tsx` "the Notes space has no Add task in the header".

## 2. The rail

- [x] 2.1 In the rail the header stacks the workspace picture, Search and Add task; `SidebarFooter` drops its rail Search item (D3). Verify: `npx vitest run src/app/sidebar.test.tsx` with "…the rail keeps Search in its footer" rewritten to "the rail keeps Search at the top, above Add task" and "Icon rail…" updated to the new scenario; `npx vitest run src/app/sidebarFooter.test.tsx` passes with its rail assertions on the footer's items updated.

## 3. The project row's end

- [x] 3.1 `ui-room-row`, `ui-room-menu` and `ui-room-trail` in `web/src/index.css` (fine pointer with hover only; D4). `SidebarItem` gets `reveal` and `trail="room"`; project rows in `SidebarProjects.tsx` use them outside every count on, the unread dot stays inline and "Shared project" stays in the name. The first version's `.ui-reveal-room` is removed. Verify: tests in `sidebar.test.tsx` "the shared mark keeps 'Shared project' in the row's name" and "a project row's end lays over the name with a mouse" (the trail and the menu are positioned and the styles are as D4), `npm test -- src/ui/tokens`. In Chromium at 1280 px on the seeded preview: at rest the name of "Home renovation…" runs to the row's end, and on hover its left edge and text do not move while the mark, count and menu show. At 768 px with touch the row is as before.
- [x] 3.2 The touch scenario "A long project name on a tablet" of "Sidebar rows on touch give the name the room" still holds. Verify: its existing test in `sidebar.test.tsx` passes unchanged. (Done: the scenario's test is `rowMenuHold.test.tsx` "the styles", not `sidebar.test.tsx`; it passes unchanged.)

## 4. Stories, docs and checks

- [x] 4.1 Stories `Default`, `Collapsed`, `Markers` and `NotesSpace` in `web/src/app/sidebar.stories.tsx` show the new header and rail. Verify: `make ui-lint` passes (story coverage); the stories looked at in Storybook in light and dark.
- [x] 4.2 `docs/interface-guide.md` (the sidebar paragraph: header row, rail, the shared mark), `docs/quick-add.md` (where Add task is), `docs/sharing.md` (the people icon with a mouse). Verify: `make docs` and `make docs-check` pass.
- [x] 4.3 Before and after shots: `make shots SCREENS=today,project WIDTHS=1280,768,390` in light and dark; an independent look with the `ui-reviewer` agent. Verify: its findings fixed or recorded here.
  Done 2026-12-07, two independent reviews. Fixed: the + moved after Search and became a ghost icon (first review 1, 2); the row's end lies over the name, so the name gains the slots' room and never moves (first review 3, 4); in Notes the + keeps its empty place, so Search does not move (second review 2); the trail stays on one line on touch (second review 6); a 1.5 rem fade (second review 3). Recorded, not changed:
  - A compose glyph instead of the plus: the icon set has none, and adding one needs `scripts/icons-sync.mjs` with a lucide-static package (second review 1).
  - The current project shows its mark and count at rest, as the spec scenario "The project on screen" keeps (second review 4).
  - Shared projects carry no mark at rest with a mouse, which is this change's choice (D4, second review 5).
  - The menu's end edge against the name's ellipsis (second review 7).
  - The printed counts on the folded Labels and Views headings are older (second review 9).
  - "7" beside the people mark can read as a member count (first review 5): the count is in the row's name, and the follow-up for the other rows can revisit it.
- [x] 4.4 `npm test` and `npm run build` in `web/`, `make ui-lint`, `make check`. Verify: all pass.
  - The full `npm test`, `npm run build`, `make ui-lint` and `make check` passed in CI on #2661 before it merged (2026-12-08).
- [x] 4.5 Changelog fragment `changelog.d/Changed/sidebar-room.md` and a row in ROADMAP.md under "UX polish (2026-11 feedback)". Verify: `node --test scripts/repo-checks.test.mjs`.

## Workflow follow-up

- Archive with `/opsx:archive` after the pull request merges; `openspec validate --all --strict` passes after archiving.
