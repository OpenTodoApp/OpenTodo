## Why

Two phone requests ask for the same thing from opposite ends. #2089 wants the bottom bar configurable, with Projects in place of Upcoming for someone who lives in projects. #2011 wants Notes reachable from the bottom of the screen, since the Tasks/Notes switch sits at the top of the drawer, out of a thumb's reach.

Today the bar is Inbox, Today and Upcoming in the user's destination order, then Search, and the specs say so on purpose: `app-shell` "Phone navigation" says "the bar SHALL NOT gain further destinations", "Sidebar structure" says All projects is "not from a seventh destination", and "Sidebar spaces" keeps Notes a space, not a destination. `tabBarDestinations` already reads `sidebar_order` but keeps only those three. So changing it is a product decision, and this change only proposes it. It contains no code.

## What Changes

- **The bar holds the first three primary destinations the sidebar shows**, in the user's destination order, then Search. That means any of the six fixed destinations, or a promoted one that is on in the current workspace. Reordering the sidebar in Settings → Appearance is how the bar is configured, with no new setting and no new field. With no stored order and nothing promoted, the bar is still Inbox, Today, Upcoming and Search, so nobody's bar changes unless they act.
- **Projects and Notes become promotable destinations** (off by default), like Completed or Focus. Promoting Projects adds a row opening All projects. Promoting Notes adds a row opening the Notes page, in the Tasks space, while Notes is on. Moving either into the first three puts it in the bar. This is how #2089's Projects and #2011's Notes reach the bottom of the screen.
- **The drawer lists the shown primary destinations the bar does not hold.** By default that is still Anytime, Calendar and Views. A displaced Inbox or Today moves into the drawer with its count.
- **Counts and holds stay with Inbox and Today wherever they sit.** No other tab gains a count or a hold. The add button is unchanged: it adds a task, and on the Notes page it starts a note, as it does today.
- Tabs stay 56 px tall with targets of at least 44 px. The bar never holds more than three destinations and Search, so the 360 px layout, the loading skeleton's four shapes and the add button do not change.

## Options considered

1. **Recommended: the bar follows the sidebar order, and Projects and Notes become promotable.** It answers both issues with one rule the user already knows from desktop.
2. **The bar follows the sidebar order only (no new promotable entries).** This is the smallest change: Calendar, Anytime, Views, Focus, Habits, Completed and the other existing destinations can then sit in the bar. It does not give Projects or Notes a tab, so it answers neither issue's example.
3. **#2011 only: the Tasks/Notes switch moves to the bottom of the phone drawer.** It is independent of the bar and could ship on its own, but it leaves #2089 open.
4. **A separate "Tab bar" setting.** Rejected: it would be a second ordered list of the same destinations, and could drift from the sidebar.
5. **A fifth tab.** Rejected: at 360 px, five tabs and the add button leave less than 44 px per name, and long translations already wrap (#2370, #2539).

## Capabilities

### Modified Capabilities

- `app-shell`: "Phone navigation" (the bar's three destinations follow the order), "Phone drawer" (it lists what the bar does not hold), "Sidebar structure" (Projects and Notes promotable).
- `appearance-preferences`: "Sidebar destinations preference" (adds `projects` and `notes`), "Primary destination order" (the phone sentence).

## Impact

- Web only: `web/src/lib/appearance.ts` (`tabBarDestinations`, `PROMOTABLE`), `web/src/app/TabBar.tsx` (tabs built from the destinations' sidebar entries), `web/src/app/sidebarDestinations.tsx` (`TAB_BAR_VIEWS` becomes the bar's actual destinations; Projects and Notes entries), `web/src/app/AppearanceSection.tsx` (two new switches). Existing strings "Projects" and "Notes" are reused, so no new translations are expected beyond the switch labels, which use the existing "Show {name} among the primary items".
- Data: none new. `sidebar_destinations` gains two possible entries (`projects`, `notes`). Older clients ignore unknown entries and keep them (already specified). No op schema change, server change, new env var or dependency.
- Conflicts with open work: #2548 (All workspaces) edits `useDestinations` and specifies that "the tab bar SHALL keep its tabs" there. Whichever lands second must decide what a non-combined tab (Anytime, Projects, Notes) does in All workspaces (proposed: what the Inbox tab does there, switch to the default workspace). #2218 changes the bar's scroll behaviour only. #2539's text-size check should cover every name that can now be a tab.
- Out of scope: arbitrary items (a project, a label, a saved view) as tabs, the Search tab's place, the add button, and native tab bars in the shells (they show the web app's bar).
- Roadmap: phone feedback (`mobile-native-feel`, #1477's feedback list that #2011 comes from).
