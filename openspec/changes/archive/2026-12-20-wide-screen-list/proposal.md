# A list reads in a column on a very wide screen

## Why

GitHub issue #3260: on a 2560 px or ultrawide screen, a list page stretches its rows across the whole surface, so a row's date and project sit far from its title. The maintainer chose variant A of the workbench proposal (PR 3310).

## What Changes

- When the list page's surface is at least 100 rem wide, a list of rows keeps to a 64 rem column from the same left edge; the space on the right stays empty.
- Below 100 rem (laptops, 1080p screens, the list beside the docked panel) nothing changes.
- A board, a timeline and the Columns layout keep the whole surface.
- Pure CSS: a container query on the list's room; no setting.

No new op field, no route, no environment variable. ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `app-shell`: list pages on very wide surfaces.
