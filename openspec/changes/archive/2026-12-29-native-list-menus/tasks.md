## 1. Contract and web

- [x] 1.1 `ShellListSection.menu` and the `menu`, `section-menu`, `add-section` actions in `channel.json`; `make bridge-contract`
- [x] 1.2 More options last in every native list's menu, Display options in Today's, Add a section in an editable project's, a menu on each editable section (vitest `src/app/surfaces/listView.test.tsx`, `todayView.test.tsx`)
- [x] 1.3 The intents ask the page's menu, a section's menu or Add section (vitest `src/lib/intents/tasks.test.ts`); the header opens its menu (`src/ui/patterns/pageMenuRequest.test.tsx`); the section heading and Add section answer (`src/app/sectionMenu.test.tsx`)
- [x] 1.4 `covered` while the person types in the list page (vitest `src/app/ShellChannelHost.test.tsx`)

## 2. Shells

- [x] 2.1 Android and iOS draw a section's menu button and send its task (CI builds of `ci.yml`)

## 3. Docs and checks

- [x] 3.1 ROADMAP row, changelog fragment `changelog.d/Fixed/native-list-menus.md`, `make docs`
- [x] 3.2 `npm test` (touched files), typecheck and lint in web/, `make openspec-validate`, Android and iOS builds in CI
- [ ] 3.3 Device check through TestFlight: More options in a project, a label, the Inbox, Today and Upcoming; a section's Rename; Add a section Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
