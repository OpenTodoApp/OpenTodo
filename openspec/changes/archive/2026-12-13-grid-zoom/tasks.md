## 1. Grid scale

- [x] 1.1 `GridPrefs.hourHeight` with its bounds and default (`npx vitest run src/lib/calendar.test.ts`)
- [x] 1.2 The grid's pixels per minute from a context in the columns, blocks, slots, frames, gutter and drag (`npx vitest run src/app/calendar src/app/calendarResizeStart.test.tsx src/app/calendarAdd.test.tsx`)

## 2. Zoom

- [x] 2.1 Ctrl/⌘ + wheel, Safari's pinch and a two-finger pinch on the grid, anchored, saved per device (`npx vitest run src/app/calendarZoom.test.tsx`)
- [x] 2.2 Zoom in and Zoom out in the ⋯ menu, disabled at the bounds (`npx vitest run src/app/calendarZoom.test.tsx`)
- [x] 2.3 The guide: `docs/calendar-add-and-colour.md` "Zoom the hours" (`make docs-check`)
