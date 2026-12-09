# Design

## D1. The crumb opens the home

The crumb's link already has `href="/settings"`; its click handler navigates to the first section instead. It navigates to `{ view: 'settings' }`, the route `/settings` resolves to, so the link and the click agree.

## D2. No slide inside Settings from 1024 px

`navDirection` stays a pure function of two routes. `showRouteChange` returns `none` when both routes are Settings routes and `SETTINGS_TWO_COLUMN_QUERY` matches, the query Settings itself uses to show the pane, so the transition and the layout switch at the same width. Entering or leaving Settings keeps its direction. The query is read at the moment of the change, so a window resized across 1024 px behaves as its current layout.

Alternatives: giving the pane its own `view-transition-name` so only the page slides. Rejected: the page next to a fixed list still slides sideways, which reads as depth the layout does not have.
