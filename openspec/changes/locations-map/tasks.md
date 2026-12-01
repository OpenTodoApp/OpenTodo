## 1. Map

- [ ] 1.1 `MapView.tsx`: points with ids, a selected pin (larger, draggable, `onMove`), pin clicks (`onSelect`), a draft pin, reminder circles (GeoJSON fill and outline in the accent), and framing only when the set of points changes; the existing callers (preview, editor, assistant) behave as before (`npm test -- locations assistantBlocks`)
- [ ] 1.2 `index.css`: the dark map filter on `.maplibregl-canvas` under the `dark` variant (screenshots at 1280 px, dark)

## 2. Locations page

- [ ] 2.1 `lib/locations.ts`: `useLocationReminders()`, the live armed arrive and leave reminders (`npm test -- places`)
- [ ] 2.2 `PlacesView.tsx`: two panes from 64 rem with maps on, WebGL and a connection; the stacked column otherwise; falls back when the map fails (`places.test.tsx` "two panes", "Maps off")
- [ ] 2.3 Selection: a row selects, the count opens the task list, a pin selects its row (`places.test.tsx` "selection")
- [ ] 2.4 Adding from the map: draft pin, form with coordinates, reverse address that never overwrites typed text, Cancel writes nothing (`places.test.tsx` "add from the map")
- [ ] 2.5 Edit replaces Rename: name, address and coordinates, one op per changed field, cleared coordinates write `geo: null`; dragging the selected pin writes `geo` (`places.test.tsx` "edit")
- [ ] 2.6 Reminder circles for open linked tasks' armed location reminders (`places.test.tsx` "circles")
- [ ] 2.7 Empty state cut to a title and one line

## 3. Docs and checks

- [ ] 3.1 `docs/locations-and-places.md`; `make docs`, `make docs-check`; strings in every catalog (`make i18n-check`)
- [ ] 3.2 Stories: Locations page wide and empty; changelog fragment `changelog.d/Changed/locations-map.md`
- [ ] 3.3 `npm run typecheck`, `npm run lint`, `make openspec-validate`, `make bundle-budget`, vitest on `src/app/locations`, `src/app` and `src/phone`
