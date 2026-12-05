# Tasks

Proposal only: nothing below is built until the maintainer answers the open questions in `design.md`.

## 0. Decision

- [ ] 0.1 The maintainer accepts D1 (the bar follows the order) and chooses D2 (Projects and Notes promotable) or option 3 (the space switch at the bottom of the drawer) for #2011. Verify: a comment on the pull request.

## 1. One list of shown destinations

- [ ] 1.1 Move each primary destination's route, name, icon and "is current" rule out of `useDestinations` into data (`sidebarDestinations.tsx`), and a `shownDestinations(row, on, habits)` that both the sidebar and the bar read. Verify: `sidebar.test.tsx` and `phoneDrawer.test.tsx` pass unchanged.
- [ ] 1.2 `tabBarDestinations` returns the first three shown destinations (design D1); a destination off in the workspace is skipped. Verify: `appearance.test.ts`: default, `calendar,upcoming` gives Calendar, Upcoming, Inbox; a promoted Focus moved first; Calendar off skips it; unknown ids ignored.

## 2. Projects and Notes promotable

- [ ] 2.1 `PROMOTABLE` gains `projects` and `notes` (design D2); neither enters More; Notes only while the Notes feature is on. Verify: `appearance.test.tsx`: turning Projects on writes one `user_prefs` op, offline; an older stored list keeps unknown entries.
- [ ] 2.2 The two switches in Settings → Appearance, names from the existing "Projects" and "Notes" strings. Verify: `appearance.test.tsx`; `npm run i18n:check` (or the repo's catalogue check) shows no missing key.

## 3. The bar and the drawer

- [ ] 3.1 `TabBar` builds its tabs from the shown destinations (design D3); counts and holds stay on Inbox and Today wherever they sit (D4). Verify: `tabBar.test.tsx`: Calendar first shows Calendar current on Week; Inbox third keeps its dot and hold; Calendar has no dot.
- [ ] 3.2 The drawer leaves out the bar's actual three (D5). Verify: `phoneDrawer.test.tsx`: with Calendar, Anytime, Today first, the drawer lists Inbox with its count, Upcoming and Views.
- [ ] 3.3 Every name that can be a tab passes the tab label check at 360 and 390 px in every language (D6). Verify: `scripts/ui-check/text-size.spec.ts` extended (after #2539).
- [ ] 3.4 All workspaces: a tab whose destination is not combined switches to the default workspace (if #2548 has landed). Verify: `allWorkspaces.test.tsx`.

## 4. Docs and checks

- [ ] 4.1 Help: the sidebar order page says the first three are the phone's tab bar. Verify: `make docs` and `make docs-check`.
- [ ] 4.2 Shots at 390 px light and dark: default bar, Projects in the bar, Notes in the bar. Verify: `make shots`, attached to the pull request.
- [ ] 4.3 Changelog fragment `changelog.d/Changed/tab-bar-follows-sidebar.md`; `make check`. Verify: CI green.
