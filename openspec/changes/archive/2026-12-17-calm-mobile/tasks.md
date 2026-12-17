# Tasks

## 1. Proposal

- [x] 1.1 Draw the chosen phone and tablet in `web/src/proposals/calm-mobile.stories.tsx`. Verify: `npx vitest run src/proposals` passes in `web/`.
- [x] 1.2 Record the decisions in `docs/design-decisions.md`. Verify: `make docs-check`.
- [x] 1.3 `make proposal-shots NAME=calm-mobile` and attach the shots to the pull request; the maintainer confirms. Verify: the shots are in the pull request.

## 2. Phone build (web)

- [x] 2.1 Tab pill with four icon tabs and the round New task button in `PhoneChrome`; search top-left; the bell stays in the menu. Verify: `npm test` (phone chrome tests) and `make shots` at 390 px, light and dark.
- [x] 2.2 Today: habits as one row opening the Habits page. Verify: a test that Today shows one Habits row with "0 of 3".
- [x] 2.3 Upcoming: fixed day strip; tapping a day scrolls to its first task; "Nothing planned" on empty days. Verify: a test that tapping Friday scrolls Friday's group into view.
- [x] 2.4 Projects tab: cards with segmented progress and the next task; feature tiles only while on. Verify: a test that turning Notes off removes its tile.
- [x] 2.5 Task page: grouped Add detail sheet; per-fact sheet with Change and Remove. Verify: a test that Remove on Priority clears it and Add detail offers it again.

## 3. Tablet build (web)

- [x] 3.1 Icon rail and floating task panel between 768 and 1279 px. Verify: `make shots` at 1180 px, light and dark; Escape closes the panel.

## 4. Native

- [x] 4.1 Mirror the tab pill in the iOS and Android frames: the three lists then Projects, icons only, Search kept for an older web app (D6). Verify: the native shells build in CI and FrameTests pass.
- [x] 4.2 Mirror the tablet rail and the floating task panel in the native tablet layouts. Verify: the native shells build in CI.
- [x] 4.3 Mirror the phone screens in the native lists: Today's Habits row with its count, and Upcoming's week as pinned circles with "Nothing planned". Verify: the native shells build in CI and ListsUiTest passes.
- [x] 4.4 Luce and Notte as the default light and dark tokens, regenerated for the native kits and the Watch (D7). Verify: the token, theme and contrast tests pass, and the native shells build in CI.
