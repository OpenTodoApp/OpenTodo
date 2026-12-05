## Context

`tabBarDestinations(row)` returns `orderDestinations(['inbox','today','upcoming'], row.sidebar_order)`. It reorders the three, but drops everything else. `TabBar` has a fixed `TABS` table for those three and Search. `sidebarDestinations.tsx` hides the bar's three from the phone drawer with a fixed `TAB_BAR_VIEWS` set. The sidebar's own order (`orderedPrimary`) already merges the six fixed destinations and the promoted ones, after removing those whose feature is off in the workspace (`routeOn`).

This is a proposal for the maintainer's decision; nothing here is built yet.

## Goals / Non-Goals

**Goals:** one rule for what the bar holds, configured where the sidebar is configured; Projects and Notes reachable from the bottom of the screen; nothing changes for anyone who has not reordered or promoted.

**Non-Goals:** a separate tab bar setting, a fifth tab, items (a project, a label, a view) as tabs, moving Search or the add button.

## Decisions

### D1. The bar holds the first three shown primary destinations
The bar takes the list the sidebar draws as its primary rows (fixed six plus promoted, minus those off in this workspace or, for Habits, off for the user), in the user's order, and keeps the first three. Search follows. Computing it from the same list as the sidebar (one function, used by both) means the bar can never name a destination the sidebar hides. A feature turned off in the workspace drops its tab and the next destination moves up.

*Alternative:* a separate stored `tab_bar` field. Rejected as a second list of the same things.

### D2. Projects and Notes are promotable, off by default
`PROMOTABLE` gains `projects` (route `/projects`, icon `folder`) and `notes` (route `/notes`, icon `notebook-pen`, only while the Notes feature is on). They are not in the More group: Projects already has the group's "All" and `g Shift+P`, and Notes has the space switch. Promoting adds a primary row on every device after sync, which the user can then move. The interface budget counts the six fixed destinations; promoted rows already sit after them, as Completed or Focus do today.

A promoted Notes row lives in the Tasks space only; in the Notes space the primary rows are replaced as "Sidebar spaces" says, and opening the Notes page shows the Notes space as it already does. The tab bar is the same in both spaces, as now.

*Alternative:* no new entries (option 2 of the proposal). Smallest, but neither issue's example is met.

### D3. A tab is its sidebar row
A tab uses the destination's sidebar name and icon. It opens what the row opens (Calendar opens the last used calendar page) and is current where the row is current: Calendar on Day, Week, Month, Quarter and Plan; Views on the Views pages; Notes on the Notes page and any note; Projects on All projects. This means extracting the destinations' route, label, icon and "is current" rule from `useDestinations` into data that both `TabBar` and the sidebar read, instead of `TabBar`'s own table.

### D4. Counts and holds stay with Inbox and Today
The accent dot and the spoken count stay on Inbox and Today wherever they sit, and still hide on the current tab. The holds (Today: the next timed task; Inbox: quick add) stay on those two. Other tabs have neither. A displaced Inbox or Today in the drawer shows its count as a drawer row does now.

### D5. The drawer shows what the bar does not hold
`TAB_BAR_VIEWS` becomes the bar's three destinations from D1. With the default order the drawer is unchanged (Anytime, Calendar, Views).

### D6. Fixed size
The bar still has exactly four tabs, 56 px tall (40 px minimised) and at least 44 px wide at 360 px with the add button, so `TAB_FRAME`, the skeleton's four shapes and `--tab-bar-h` do not change. Longer names (Completed, Calendar, Projects, Anytime, Updates and their translations) follow the label rule from #2370: up to two lines broken at spaces, then an ellipsis. #2539's text-size check is extended to every name that can be a tab.

## Data model impact

None new. `user_prefs.sidebar_destinations` (existing, comma list) may hold `projects` and `notes`; `user_prefs.sidebar_order` (existing) may then order them. Both are written through `mutate()`, offline first, last-writer-wins, as today. Older clients ignore the unknown entries and keep them (`appearance-preferences` already requires this), so their bar stays Inbox, Today, Upcoming until they update. No op schema change, no dependency, no effect on image size or memory.

## Interface budget

No row of chrome added; no task property; primary destinations stay the six fixed plus the user's own promotions; no scroll region; no shortcut. Settings → Appearance gains two switch rows in the existing destinations list.

## Risks / Trade-offs

- **Hidden configuration.** People may not guess that the sidebar order sets the bar. Mitigation: the Appearance destinations description can say "The first three are the phone's tab bar." (one line, no new control), and the Help page on sidebar order says it too.
- **A bar without Inbox.** Quick add still files into the Inbox, and the Inbox stays in the drawer with its count. The Inbox hold is lost while it is not a tab; that is acceptable.
- **All workspaces (#2548).** There the sidebar lists only Today, Upcoming and Calendar but the bar "keeps its tabs". Proposed: the bar keeps the user's tabs; a tab whose destination is not combined (Inbox, Anytime, Projects, Notes) switches to the default workspace, as the Inbox tab does in that change. Whichever of the two lands second settles this.
- **Open Loops first.** The destination list is disabled there in Settings, but the stored order applies, so the bar follows it as the sidebar does.

## Open Questions (for the maintainer)

1. Accept the bar following the sidebar order (D1), which reverses "the bar SHALL NOT gain further destinations" in spirit even though the count stays at three?
2. Accept Projects and Notes as promotable destinations (D2), or ship D1 alone and answer #2011 with option 3 (the space switch at the bottom of the drawer)?
3. Should the Appearance list mark the first three as "Tab bar on a phone"? This proposal assumes a one-line description, not a marker.
