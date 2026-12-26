# Design

## D1 Which tasks, how far

Open tasks whose location has coordinates readable here: the linked saved location's while it exists (as location reminders do, `reminderPoint`), else the task's own snapshot. Straight-line (haversine) distance; travel distance would need a routing service. Grouped by saved location, else by point, nearest group first, tasks in their own order. Same exclusions as the cross-project lists (`listed`, not someone else's).

## D2 The position stays on the device

Read with the browser's geolocation (the shells' web views pass it through), asked on a tap, or at once when the permission is already granted. Kept in component state only: not in IndexedDB, localStorage, synced data or any request. No background watching and no notification: arrive reminders already notify, per task. No server route, no op field: data model unchanged.

## D3 Radius

Three choices, 500 m, 2 km (default) and 5 km, as a segmented control; the choice is a device setting in localStorage (`nearby:radius`), since it depends on where the device is used.

## D4 Where it lives

Prototype canvas https://claude.ai/artifact/GJwWubFniru2Mvh18u73uF: A a tab inside Locations, B a view of its own, C a row on Today. Chosen: **B** (picked for the maintainer on 26 December 2026, recommended; easy to change). A destination of its own, in the More group right after Locations (never primary, so the six-destination budget is kept), in the palette, and as a built-in place of the phone's tab bar (`tab_bar` value `nearby`). The native frames have no Nearby icon yet: the bridge sends the saved-view icon, so the contract is unchanged.

Patterns used (docs/design-patterns.md): page header, segmented control, list group header with a trailing note, task rows, empty state with one action. Interface budget: one row of chrome (the radius control) above the first group; rows unchanged; one scroll region; no new shortcut (the palette entry only).

No proposal story was drawn in the workbench: the choice was made on the canvas, and the screen gets its regular story.

## Size

No dependency. One lazy screen chunk; the entry chunk grows only by the route and the tab bar's name and icon.
