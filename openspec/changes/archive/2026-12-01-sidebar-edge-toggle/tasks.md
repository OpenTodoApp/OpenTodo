## 1. Stable switch

- [x] 1.1 `index.css`: the sidebar's scroller reserves its scrollbar's room, the rail draws none; measured in Chromium with scrollbars shown at 1280 px: the switch's halves are 106 + 106 px in both spaces (were 105.8 + 106.2 and 110.8 + 111.2)
- [x] 1.2 `SpaceSwitch.tsx`: equal halves of the row in every language (`sidebarSpace.test.tsx` "the two halves are equal columns"; German and Turkish screenshots)

## 2. Edge toggle

- [x] 2.1 `SidebarEdgeToggle.tsx` in the shell's column from 1024 px, named for its action, `aria-expanded`, `aria-controls`, `[` in its tooltip; collapses and expands (`sidebar.test.tsx` "[ toggles the rail")
- [x] 2.2 Shown on hover of the sidebar, on its own or the drag edge's keyboard focus, on touch and on the rail (`index.css`; screenshots at rest, focused, collapsed, right to left)
- [x] 2.2a On touch a 24 px circle with a 44 px tall target, 36 or 33 px wide, clear of Search, the rail's picture and the page header's first control; 10 px from the picture on the rail (`scripts/ui-check/edge-toggle.spec.ts`; probed at 1180×820 with touch)
- [x] 2.3 The page header's toggle, `sidebarToggle.ts` and the rail's Expand button removed (`sidebarFooter.test.tsx` "the icon rail stacks", `scripts/ui-check/header-row.spec.ts`)
- [x] 2.4 "Expand sidebar" and "Collapse sidebar" removed from every catalog (`make i18n-check`)

## 3. Docs and checks

- [x] 3.1 `docs/interface-guide.md`, `docs/sidebar-counts-and-order.md`; `make docs`, `make docs-check`
- [x] 3.2 Changelog fragments `changelog.d/Changed/sidebar-edge-toggle.md` and `changelog.d/Fixed/sidebar-edge-toggle.md`
- [x] 3.3 `npm run typecheck`, `npm run lint`, `make ui-lint`, `make openspec-validate`, `make repo-check`, `make bundle-budget`, vitest of the sidebar, space, footer, layout and `ui/patterns` suites; the whole `src/app` and `src/phone` suites in CI (a local run timed out on a loaded machine)
