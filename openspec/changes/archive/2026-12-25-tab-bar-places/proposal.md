# Proposal

## Why

Two people who moved from Todoist asked on 25 December 2026 to choose what the phone's bottom bar holds: one wants Calendar there, the other a saved view ("Opening the menu, scrolling to and tapping the view every time is tedious"). Today the bar holds Inbox, Today and Upcoming in the sidebar's order, then Projects, and the spec forbids anything else; Calendar, Anytime, saved views and projects are two taps and a scroll away in the drawer.

## What Changes

- Settings → Appearance → Layout gains **Tab bar**, shown where the app has a tab bar or the touch tablet's rail: the bar's four places in order, each chosen from Inbox, Today, Upcoming, Anytime, Calendar, Projects, Notes and Habits (while their feature is on), the person's saved views and their projects, each with Move up and Move down, and Reset.
- The choice is a new synced field of the preferences row. Without it the bar is exactly today's. A place that is gone (a deleted view, an archived project, a feature turned off) is replaced by the first default place the bar does not hold.
- The web tab bar, the touch tablet's rail, and the Android and iOS native frames draw the chosen places; the drawer leaves out the destinations the bar holds.
- The bridge contract gains the bar's places (each an id, an icon, a name), the id of the place that is open, and an `item` intent for a tap or hold on any place.

Out of scope: more or fewer than four places, labels and filters other than saved views, a project's own icon or colour in the bar (a project shows one generic icon, a saved view another), editing the bar by holding it (variant C of the prototype), the desktop sidebar. No route, environment variable or dependency.

Roadmap: none (an enhancement of the phone's navigation asked for by users; within the scope rule of enhancements, bugs and multi-device).

## Capabilities

### Modified Capabilities

- `app-shell`
- `appearance-preferences`
- `native-surfaces`
- `native-shells`

## Impact

`internal/sync/ops.go` (one additive `user_prefs` field `tab_bar`), `web/src/lib/appearance.ts`, `web/src/app/TabBar.tsx`, the drawer, Settings → Appearance → Layout, `mobile/contract/schema/channel.json` and the generated contract, the Android and iOS frames (`TabBar`, rail, controller), new native icons for Anytime, Calendar, Notes, Habits, a saved view and a project.
