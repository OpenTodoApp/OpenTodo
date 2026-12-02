## 1. Map

- [x] 1.1 `MapView.tsx`: points with ids, a selected pin (larger, draggable, `onMove`), pin clicks (`onSelect`), a draft pin, reminder circles (GeoJSON fill and outline in the accent), and framing only when the set of points changes; the existing callers (preview, editor, assistant) behave as before (`npm test -- locations assistantBlocks`)
- [x] 1.2 `index.css`: the dark map filter on `.maplibregl-canvas` under the `dark` variant (screenshots at 1280 px, dark)

## 2. Locations page

- [x] 2.1 `lib/locations.ts`: `useLocationReminders()`, the live armed arrive and leave reminders (`locationsMap.test.tsx` "circles")
- [x] 2.2 `PlacesView.tsx`: two panes from 64 rem with maps on, WebGL and a connection; the stacked column otherwise; falls back when the map fails (`locationsMap.test.tsx` "two panes")
- [x] 2.3 Selection: a row selects, the count opens the task list, a pin selects its row (`locationsMap.test.tsx` "selection")
- [x] 2.4 Adding from the map: draft pin, form with coordinates, reverse address that never overwrites typed text, Cancel writes nothing (`locationsMap.test.tsx` "add from the map")
- [x] 2.5 Edit replaces Rename: name, address and coordinates, one op per changed field, cleared coordinates write `geo: null`; dragging the selected pin writes `geo` (`locationsMap.test.tsx` "edit")
- [x] 2.6 Reminder circles for open linked tasks' armed location reminders (`locationsMap.test.tsx` "circles")
- [x] 2.7 Empty state cut to a title and one line

## 3. Docs and checks

- [x] 3.1 `docs/locations-and-places.md`; `make docs`, `make docs-check`; strings in every catalog (`make i18n-check`)
- [x] 3.2 Story: Locations page, empty (the workbench has no map proxy, so the two-pane page is checked in `locationsMap.test.tsx` and by screenshots); changelog fragment `changelog.d/Changed/locations-map.md`
- [x] 3.3 `npm run typecheck`, `npm run lint`, `make openspec-validate`, `make bundle-budget`, vitest on `src/app/locations`, `src/app` and `src/phone`
