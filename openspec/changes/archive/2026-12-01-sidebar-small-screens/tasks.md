## 1. One scroller between the workspace row and the footer

- [x] 1.1 `Sidebar.tsx`: the Tasks and Notes switch, Add task and the primary destinations (with the More row) move into `[data-sidebar-scroll]`; the header row's bottom margin becomes the scroller's top padding, so a sidebar that fits looks the same (`sidebar.test.tsx` "one scroller": the destinations and the More menu are inside the scroller, the workspace row and the account outside; `npm test` and `npm run build` in web/)
- [x] 1.2 `scripts/e2e-sidebar.mjs`, run by `scripts/e2e.sh`: every destination promoted, favourites, labels, views and fourteen projects; at 1024×600, 800×500, 1280×720, 512×1036 and 390×640 the last project and the last favourite can be scrolled to and clicked, the footer is on screen and the page does not scroll (fails on main at every size but 512×1036, passes with 1.1)
- [x] 1.3 Changelog fragment `changelog.d/Fixed/sidebar-small-screens.md`
