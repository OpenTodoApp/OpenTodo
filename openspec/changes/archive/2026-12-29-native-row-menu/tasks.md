## 1. Web

- [x] 1.1 Row actions: Today/Tomorrow, Move up/down where the list reorders, More actions…, at most twelve (vitest `src/app/surfaces/todayView.test.tsx`, fixtures)
- [x] 1.2 `move-up` / `move-down` with the list's route write the drag's order (vitest `src/app/surfaces/listView.test.tsx`, `src/lib/intents/tasks.test.ts`)
- [x] 1.3 `row-menu` opens the phone row's menu for the task (vitest `src/phone/phoneLists.test.tsx`)

## 2. Docs and checks

- [x] 2.1 ROADMAP row, changelog fragment `changelog.d/Fixed/native-row-menu.md`, iOS and Android docs, `make docs`
- [x] 2.2 Typecheck, lint, `make openspec-validate`, Android and iOS unit tests in CI
- [ ] 2.3 Device check on an iPhone through TestFlight: Move up in Upcoming, More actions → Labels Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
