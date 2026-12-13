## Decisions

- **D1 One scale.** The grid's pixels per minute were a constant (`PX_PER_MIN`, 0.8). They become a React context (`GridScale`) that the Day and Week view provides from its zoom; the columns, blocks, slots, frame bands, the hour gutter and the drag read it. Other users of `DayColumn` keep the default.
- **D2 Bounds.** 24 to 192 px per hour, 48 by default. 24 px shows a 16-hour day in about 400 px; 192 px gives a 15-minute block 48 px, two title lines. The live value is not rounded, so slow trackpad pinches add up; the stored one is whole pixels.
- **D3 Device preference.** `hourHeight` joins the grid preferences in the device's meta store (`calendar.grid`, time-blocking D7): not an op, never synced. A missing or out-of-range value reads as 48. It is saved 400 ms after the gesture rests, so a pinch writes once.
- **D4 Without a gesture.** Zoom in (×1.25) and Zoom out (×0.8) in the ⋯ menu, about the middle of the view, rather than a Settings row: they sit where the grid is and reuse existing strings. They are shown where the time grid is (Day, and Week at 640 px and wider).
- **D5 Anchor.** Before a zoom the minute under the pointer is computed from the scroller's position and the top of the hour gutter (below the day heads); after the grid is drawn at the new height the scroller is moved so that minute is under the pointer again.
- **D6 Events.** `wheel` with Ctrl or ⌘ (non-passive, so the page does not zoom), Safari's `gesturestart`/`gesturechange`, and two-touch `touchmove` (non-passive) on the grid's scroller. A plain scroll and a one-finger pan are left alone.

## Data model

None in the op log. One more key in the device-local grid preferences.

## Interface budget

Two menu items in the existing ⋯ menu; no chrome above the grid, no new scroll region, no shortcut.

## Size

No dependency; about 100 lines in the calendar chunk, a few bytes in `lib/calendar.ts`.
