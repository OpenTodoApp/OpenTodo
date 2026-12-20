# Tasks

- [x] 1.1 Sidebar counts: the Inbox and each project count top-level tasks, Today and Assigned to me unchanged, patched row by row with full recomputation when a parent changes; `npx vitest run src/lib/sidebarCounts.test.ts src/lib/incrementalEquivalence.test.ts` in web/.
- [x] 1.2 The Inbox header and the tab bar read the same number; `npx vitest run src/phone/phoneListParts.test.tsx` in web/; bridge fixtures updated with `UPDATE_BRIDGE_FIXTURES=1 npx vitest run src/lib/shellBridge.fixture.test.ts`.
- [x] 1.3 Project list group counts and Sub-projects rows count top-level tasks; `npx vitest run src/lib/listGroups.test.ts`.
- [x] 2.1 Docs and changelog fragment; `make docs`, `make docs-check`, `openspec validate --all --strict`.
