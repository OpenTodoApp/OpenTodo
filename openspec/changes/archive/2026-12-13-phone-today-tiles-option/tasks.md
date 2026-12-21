# Tasks

- [x] 1.1 Device key `today.tilesHidden`; `useListModel` reads it and offers `tiles` to Today's display panel below 768 px. Verify: `phoneTodayTiles.test.tsx` "the display panel offers Cards: Show or Hide".
- [x] 1.2 The phone Today leaves out the cards and the bar's ring while hidden; the native `today` view gets no tiles. Verify: `phoneTodayTiles.test.tsx` "shows them by default and leaves them out while this device hides them"; `todayView.test.tsx` (tiles `[]` without a glance).
- [x] 1.3 `docs/phone-screens.md`, a changelog fragment, `make docs`. Verify: `make docs-check` passes.
