## 1. Addresses and stored values

- [x] 1.1 `/next`, `/loop[/move]`, `/review/daily` and `/year[/date]` open Anytime by First task per project, Today and Month, replaced in place; Waiting, Someday and Assigned to me keep theirs (vitest `fewerDestinations.test.ts`)
- [x] 1.2 A start view, Last used list or calendar range that names a removed place opens its replacement without rewriting it (vitest `fewerDestinations.test.ts`, `lastList.test.ts`)
- [x] 1.3 Promotions of removed destinations are ignored and kept; a promoted Waiting, Someday or Assigned to me is a favourite until unpinned (vitest `fewerDestinations.test.ts`, `sidebar.test.tsx`)

## 2. Sidebar and Views

- [x] 2.1 Six primary destinations in every mode, within `MAX_PRIMARY_DESTINATIONS`; More without the removed places; the drawer lists Anytime, Calendar and Views (vitest `sidebar.test.tsx`, `phoneDrawer.test.tsx`, `appearance.test.tsx`)
- [x] 2.2 Views page: Built-in views with their count, Pin and the menu's slot, titled "Views › <name>", no header count, `list:` favourites in the Favourites group; "Dashboards" and "New dashboard"; no "Filter" heading over the filter panel (vitest `ViewsView.test.tsx`, `viewIcon.test.tsx`, `fewerDestinations.test.ts`)

## 3. Anytime, Today and the calendar

- [x] 3.1 Anytime's First task per project: Anytime's header and quick add, the next actions by context, the projects without one as a link that lists them with their next-step fields, remembered on the device (vitest `methodViews.test.tsx`, `phoneAllScreens.test.tsx`, `phoneListParts.test.tsx`)
- [x] 3.2 Today lists today's focus first, `f` pins and unpins by the focus style's rules, quick presses chain, Add to today’s focus in the menus, Today's row actions and the palette, yesterday's line in the header (vitest `bento.test.tsx`, `touchFocus.test.tsx`, `registry.test.tsx`, `rhythms.test.tsx`, `closeDay.test.tsx`)
- [x] 3.3 The Loop home, the Daily check and its toast, and the Year view are removed with their stories, baselines and keys; the range switch is five long (vitest `calendarPhoneChrome.test.tsx`, `quarterView.test.tsx`, `shortcuts.test.ts`)

## 4. Words, docs and checks

- [x] 4.1 Locales: new strings in every catalog, unused ones removed (`make i18n-check`)
- [x] 4.2 Docs: the method guides, views, built-in views, saved views, calendar and Help pages; `make docs` and `make docs-check`
- [x] 4.3 Scripts: e2e smoke, docs screenshots and the layout screens list follow the new places (`node --check`)
- [x] 4.4 Changelog fragment `changelog.d/Changed/fewer-destinations.md`
- [x] 4.5 `npm test` and `npm run build` in web/, `make check`, and the visual baselines regenerated in CI
