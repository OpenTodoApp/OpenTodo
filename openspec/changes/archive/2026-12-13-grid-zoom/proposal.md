## Why

The Day and Week grid always draws an hour 48 px tall. On a busy day 15-minute blocks are slivers whose titles are cut off; on a light day most of the screen is empty hours. The only way out today is browser zoom, which enlarges the whole interface, or a shorter grid, which hides the rest of the day (#2678).

## What Changes

- Ctrl (⌘ on a Mac) + scroll over the Day or Week grid makes hours taller or shorter; a trackpad pinch (which browsers send as Ctrl + wheel, and Safari as its gesture events) does the same. The page's own zoom is taken over only while the pointer is on the grid.
- A two-finger pinch on the grid on a touch screen does the same.
- The time under the pointer, or between the fingers, stays in place.
- An hour is between 24 px (a whole working day on one screen) and 192 px (a 15-minute block fits two title lines); 48 px stays the default.
- **Zoom in** and **Zoom out** in the grid's ⋯ menu zoom about the middle of the view, for keyboard and screen reader users; they stay open to press again and are disabled at the bounds.
- The height is a per-device grid preference, like the start and end hours, kept across reloads and never synced.

Out of scope: zooming the Month, the Plan, the phone's Week agenda and the project timeline; a keyboard shortcut (Ctrl/⌘ + plus and minus stay the browser's).

Roadmap: none; a refinement of `time-blocking`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `time-blocking`: grid preferences gain the hour height, and the grid can be zoomed.

## Impact

- Web: `web/src/app/calendar/useGridZoom.ts` (new), `grid.ts` (the scale context), `DayColumn.tsx`, `SlotBlock.tsx`, `FrameBand.tsx`, `CalendarView.tsx`, `web/src/lib/calendar.ts` (`GridPrefs.hourHeight`). No op field, no migration, no new environment variable, no new strings (Zoom in and Zoom out exist).
