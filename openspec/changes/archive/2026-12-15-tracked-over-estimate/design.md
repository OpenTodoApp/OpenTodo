# Design: tracked-over-estimate

## D1. Only the tracked figure changes tone

The danger tone already means "late" (interface guide: red means late). Tracked time over the estimate is the same kind of fact, so the tracked figure takes it, and the clock icon, slash and estimate keep the row's muted tone. `trackedOver` in `lib/time.ts` is the one rule: strictly greater, never with no estimate. `TrackedPair` draws `22m / 5m` for the row chip and the page's Estimate row. The accessible name stays "22 minutes tracked of 5 minutes estimated".

## D2. Where the pair shows

The row chip already joins tracked time and estimate. The panel's How line already has a tracked part beside the estimate; it keeps it (it opens Time entries) and takes the tone. The task page's facts column has no tracked figure, so its Estimate row carries the pair; activating it still opens the estimate editor. The figure is the one the row uses (`useTaskTracked`: the current occurrence's total, ticking with a running entry).

## D3. The column fits the pair

The row grid's estimate slot (4.75 rem) cut `22m / 5m` to `22m /…`. The list already knows whether any of its rows has tracked time (`useAnyTracked`); `useUnusedSlots` then adds `tracked` to the list's `slotsOff` value, and that widens the estimate slot to 6.5 rem for every row of the list, so the columns stay aligned. Lists without tracked time keep their width.

Data model: none. Bundle: one small component in the row's chunk, no dependency. Interface budget: no new item, chrome, scroll region or shortcut.
