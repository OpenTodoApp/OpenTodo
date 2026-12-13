# Tasks

- [x] 1.1 `SidebarHeader` takes a `nav` slot between the left slot and Search, in the expanded row only. Verify: `src/app/sidebar.test.tsx` and `src/app/addTaskButton.test.tsx` pass unchanged.
- [x] 1.2 `HistoryButtons` (own chunk): Back and Forward through `history.back()`/`history.forward()`, off from the Navigation API; `Sidebar` shows them in the installed app, from 768 px, without a native shell. Verify: `src/app/historyButtons.test.tsx` (shown and stepping in the installed app, Forward off; none in a browser tab; none on a phone).
- [x] 1.3 "Forward" in every catalogue. Verify: `node scripts/i18n-check.mjs` passes.
- [x] 1.4 `docs/install-app.md`, a changelog fragment, `make docs`. Verify: `make docs-check` passes.
