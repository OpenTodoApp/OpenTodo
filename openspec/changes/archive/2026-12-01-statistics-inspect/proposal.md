# Proposal

## Why

GitHub issue [#2404](https://github.com/OpenTodoApp/OpenTodo/issues/2404). The owner's feedback on Statistics: it is nice, but on a large screen it sits in a narrow column, the cards are plain, and there is no way to inspect a number. It should become modern, attractive and insightful, and stay computed on the device.

What we found:

- The page is capped at 64 rem. At 1680 px a third of the content surface is empty, and the panels stop at two columns from 1024 px whatever the room beside the sidebar.
- The tiles are outlined boxes; the panels are flat sections on the same surface. Nothing has depth, in light or dark.
- A chart's tooltip says "Tue 12 Oct: 5 completed", but there is no way to see which five. The tiles say "Done 12" or "On time 80 %" and lead nowhere.
- "Where does my time go?" splits by project only and says nothing about the previous period, though the tiles compare.

## What Changes

- **Layout by the room.** The page may widen to 100 rem. The panels flow by the content's own width (a container query): one column, two from 40 rem, three from 80 rem. In three columns "Am I keeping up?" and "When do I get things done?" are two columns wide and the Estimates and Slipping panels share the third. "A year of done tasks" moves last, full width, with larger cells when there is room. The time entries list keeps its place under the tiles and lays its rows out in two columns from 64 rem.
- **Depth from the surfaces the design system has.** The dashboard sits in one sunken well (the column style, "a container of cards"), and every tile and panel is a card on it. No shadows.
- **Tiles that show a shape.** Done and Tracked draw a small bar sparkline over the period's days, weeks or months; On time draws a meter; Streak draws the last 14 days.
- **Look behind a number.** Activating the Done, On time or Tracked tile, or a mark of a chart (a day, week or month of "Am I keeping up?", a bar of "Where does my time go?", a day of the heatmap, a weekday and hour of "When do I get things done?"), shows the tasks behind it in place, below the tiles or under that chart. Each task opens like any task. Escape or the close button hides it.
- **Breakdowns and comparison.** "Where does my time go?" switches between projects and labels, and each bar carries a mark at the previous period's value, also in its tooltip and its table.

No new page, route, op, field, setting, shortcut, sidebar entry or dependency. Nothing is **BREAKING**: no op log format change and no environment variable.

### Out of scope

- The page header (title, period chooser, menu): another workstream owns the page header.
- Task rows elsewhere in the app. The detail lists are statistics rows, not task-list rows.
- Custom date ranges, filters by project on the whole dashboard, and charts beyond the six panels.
- A card shadow: the design system keeps shadows for overlays (design D2).
- Anything on the server, the API, the CLI or MCP.

### ROADMAP

Not part of a milestone. It adds a row (`statistics-inspect`, #2404) after `statistics-time-entries` and builds on `stats-dashboard` and `statistics-time-entries`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `statistics`: "Statistics screen" (layout by the content's width), "Headline tiles" (the shapes and the details), "Dashboard panels" (order, labels, previous period), "Accessible charts" (activating a mark), "Tile and panel presentation" (cards in a well), "Time entries list" (two columns when wide), and a new requirement "Looking behind a number".
- `design-system`: "Three surfaces": the dashboard's panels are cards in a column, no longer flat sections.

## Impact

- `web/src/lib/dashboard.ts`: the model's one pass also keeps the completion and creation records, and per-day minutes and completions per label; new pure functions for the label breakdown, the previous period's breakdown and the details of a selection.
- `web/src/app/review/StatsView.tsx`, `charts.tsx`, a new `StatsDetail.tsx`: layout, cards, sparklines, the selection and its detail list.
- `web/src/index.css`: none beyond existing classes (`ui-column`, `surface-card`).
- Docs: `docs/statistics.md`, `docs/design-system.md` (surface table), the Statistics screenshots, the UI baselines of "Screens/Review and statistics" and "Screens/Statistics charts".
- New interface strings: the label breakdown names, the detail headings, "Close".
- Server, sync, op schema, API, CLI, MCP: no change.
