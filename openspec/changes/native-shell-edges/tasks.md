## 1. The page knows it runs in a shell

- [ ] 1.1 Test first: with a bridge present at boot, `<html>` has `data-native-shell` before the first render; without one it does not (vitest beside `web/src/lib/shell.test.ts`)
- [ ] 1.2 Set the attribute at boot where the root attributes are set; `npm test` and `npm run build` in `web/`

## 2. The status bar strip

- [ ] 2.1 Test first: under `[data-native-shell]` the strip is transparent; without it the strip keeps the canvas (vitest on the computed style, or the CSS test the repo already uses for root rules)
- [ ] 2.2 Make the strip transparent in the shell (`web/src/index.css`); update the comment above it to name both contexts
- [ ] 2.3 iPhone 18 Pro simulator, light and dark: Inbox, Today, a project at rest show the light under the clock with no seam; the same screens scrolled show the header's bar behind the clock and no row text there (screenshots kept for the pull request)
- [ ] 2.4 Every screen and overlay of the layout check's list (`scripts/ux-audit/layout-screens.mjs`) opened in the simulator, at rest and scrolled: nothing readable under the clock; any screen that needs its own cover is listed here and fixed
- [ ] 2.5 `make safe-area-check` passes unchanged (the installed web app keeps the strip)

## 3. The tab bar's distance from the bottom

- [ ] 3.1 Measure a system app's floating tab bar on an iPhone SE, an iPhone 18 Pro and an iPhone 18 Pro Max simulator from pixel measurements; record the overlap, the devices, the iOS version and the date in design.md D2
- [ ] 3.2 Test first: under `[data-native-shell]` the bar's, the add button's and `TAB_BAR_ROOM`'s bottom use the shell offset, never below 0.5rem; outside it they are unchanged (vitest over `phoneFrame.tsx` and `TabBar.tsx`)
- [ ] 3.3 Apply the offset (`web/src/app/phoneFrame.tsx`, `web/src/app/TabBar.tsx`)
- [ ] 3.4 Each of the three simulators: the gap under our bar matches the system bar's within 2 pt, the add button shares the bar's baseline, and the last row of a twenty-task list is fully visible above both (screenshots kept for the pull request)
- [ ] 3.5 The minimised bar and reduced motion behave as before (vitest for `useScrollDirection`, simulator check)

## 4. Checks and docs

- [ ] 4.1 Rows for both edges in the device check list (`mobile/AUDIT.md`, "Device check, after each step"), run on one iPhone; the Android app checked unchanged on one Android phone or emulator
- [ ] 4.2 `docs/ios-app.md` if it describes the screen edges; `make docs` and `make docs-check`
- [ ] 4.3 `changelog.d/Fixed/native-shell-edges.md`
- [ ] 4.4 `make check` passes; before and after shots at 390 px light and dark attached to the pull request
