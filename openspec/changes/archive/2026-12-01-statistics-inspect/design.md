# Design

## Context

Statistics (`web/src/app/review/StatsView.tsx`, `charts.tsx`) builds one model per set of rows (`buildModel`, `web/src/lib/dashboard.ts`) and slices it per period (`dashboardOf`). The page is `PageBody width="full" className="max-w-5xl"`. Tiles are `surface-card` boxes in a `dl`; panels are `ui-section-flat ui-panel-flat` figures in a grid of one column, two from `lg` (1024 px viewport). Every chart is a `ChartFigure` with a summary, "Show as table" and one roving-tabindex grid of marks (`useChartGrid`) whose hover, focus or tap shows a `ChartTooltip`. The period chooser, the menu and the page header belong to the page layout workstream and are not changed here. `statistics-time-entries` added the entries list, the Today period, `/stats?period=`, the focus return to an opened entry and the export: all of it stays as it is.

## Goals / Non-Goals

**Goals:** use the width of a large screen; tiles and panels that read as cards with depth in light and dark; a shape in each tile; the tasks behind any tile or mark, in place; a label breakdown and the previous period beside each bar; everything still computed on the device, accessible by keyboard and screen reader, from 360 px.

**Non-Goals:** the page header, task rows, custom ranges, a dashboard-wide filter, new chart types, card shadows, a chart library.

## Decisions

### D1. Columns follow the content's width, not the window's

The content is a size container (`@container/stats`). The panels' grid is one column, two from 40 rem of content and three from 80 rem; the tiles are two per row from 21.25 rem and four from 40 rem. The page may widen to 100 rem (1600 px), past which lines get too long to compare at a glance.

- **Container, not viewport (chosen).** The sidebar, a docked task panel and the tablet shells all take width from the window. At 1280 px with the sidebar the content is 60 rem: three columns there would make each panel 19 rem, narrower than the hour grid. The content's width is what the panels actually have.
- **Viewport breakpoints (rejected).** They are what we have today (`lg:`), and they are why a docked task panel squeezes two columns into 30 rem each.
- **Auto-fill columns of a minimum width (rejected).** `repeat(auto-fill, minmax(26rem, 1fr))` uses the width but leaves holes after a full-width panel and cannot keep the wide charts wide.

Three columns: "Am I keeping up?" spans two (a time series gains from width), then "Where does my time go?"; "When do I get things done?" spans two (its 24 hours need about 30 rem), and "How good are my estimates?" and "What keeps slipping?" share the third, stacked. The wrapper of those two is `display: contents` below 80 rem, so in two columns they are ordinary cells, and "What keeps slipping?" spans both columns so no row has a hole. "A year of done tasks" moves last and spans every column: it is the one panel that ignores the period, so it reads after the panels that follow it. From 72 rem its cells grow from 14 to 18 px.

The time entries list stays directly under the tiles and full width; from 64 rem its rows flow in two columns (row by row, newest first), so ten rows take five lines instead of ten.

### D2. Depth from the column well and cards, not shadows

The dashboard (tiles, list and panels) sits in one `ui-column` well, the design system's "container of cards", and each tile and panel is a `surface-card`. In light the cards are the white surface on the sunken grey; in dark they are the surface on the darker sunken step, with the column's border: depth by lightness, the way the design system separates dark surfaces.

- **A resting card shadow (rejected).** The design system keeps shadows for overlays ("Lists and cards SHALL be flat"). A shadow on Statistics alone would make it the one screen whose cards float, and changing it for every card is a design-system decision beyond this screen. We report it to the owner as an option.
- **Flat sections, only wider (rejected).** That is the current look the owner called plain.
- **A raised fill for cards in dark (rejected).** Every chart and text pair is measured on the surface (`pairs.ts`); the well gives the same separation without new pairs.

The design-system requirement "Three surfaces" no longer names the dashboard's panels as flat sections; the column style names the Statistics dashboard.

### D3. A shape in every tile

- **Done** and **Tracked**: a bar sparkline of the period's buckets, the same buckets as "Am I keeping up?" (days up to a month, weeks for a quarter, months for a year), completions or tracked minutes. Hidden on Today, a single bucket.
- **On time**: a meter of the percentage.
- **Streak**: the last 14 logical days as squares, filled for a day with a completion, today last.

The shapes are decorative (`aria-hidden`): the number, the comparison and the details carry the same facts in text, and "Am I keeping up?" has the per-bucket values in its table. They use `chart-base` and the sequential steps, never a judging colour.

Rejected: a sparkline with axes and tooltips in each tile. It would be a fifth and sixth chart to learn and keyboard through, for values the panels already show.

### D4. Look behind a number, in place

Activating a mark selects it: a click, a tap, Enter or Space on the focused mark. The panel then shows, under the chart and above its table, the tasks behind the mark: a heading with the mark's name and value ("Tue 12 Oct · 5 completed"), the tasks as rows (title; project and the time of completion, or the tracked time), ten first and "Show more", and a close button. Activating the same mark again, Escape in the chart or the close button clears it, and focus returns to the mark. The selected mark is marked (`aria-selected`, a ring), so the view and the list agree. A period change clears every selection.

Activating the Done, On time or Tracked tile does the same below the tiles: Done lists the period's completions, newest first; On time lists the completions with a due date that came after it, the ones that made the share drop, each with how many days late; Tracked lists the tasks the time went on, most first, with their minutes. One tile's details at a time; the tile shows it is pressed (`aria-expanded`).

What a mark leads to:

| Mark | Tasks |
| --- | --- |
| A day, week or month of "Am I keeping up?" | completed in it, then created in it |
| A bar of "Where does my time go?" | tracked: the tasks of that project or label, most time first; completions: the completed tasks of it |
| "Other" | the same for the projects or labels folded into it |
| A heatmap day | completed that day |
| A weekday and hour | completed in the period on that weekday, in that hour |

Activating a task row opens it the way any task opens on that screen size (`openTaskPanel`). Coming back shows Statistics as it opens: the selection is not kept, which keeps the return of a time entry (statistics-time-entries D4) the only state restored.

- **In place (chosen).** The chart stays in view beside its tasks, and two panels' details can be compared.
- **A dialog (rejected).** It covers the chart being inspected, adds an overlay layer and a focus trap for what is a list of links.
- **A filtered task list (rejected).** The list filters cannot express "completed on Tuesday at 14:00 in this period", and leaving Statistics loses the period and the chart.
- **A detail drawer to the side (rejected).** A second vertical scroll region on a screen that has one, and on a phone it is a dialog anyway.

### D5. Labels and the previous period in "Where does my time go?"

A two-option control in the panel's head chooses Projects or Labels; it is shown only when a label was used in the period. Labels count a task once per label, so the bars can sum to more than the total; a task without a label counts as "No label". The same top-five-and-other rule applies. The choice is a device convenience (`ot.stats.breakdown`).

Each bar carries a thin tick at the previous period's value of the same project or label, on the same scale. The legend names it in words ("Last week"), the tooltip reads "Work: 3h · Last week: 2h 10m", and the table gains a column for the previous period. Without a value in the previous period there is no tick and the tooltip says nothing more.

Rejected: a second bar per row (paired bars). It doubles the rows' height and reads as two series of equal weight; the tick keeps the current period the figure.

### D6. Model: one pass, records kept for details

`buildModel` keeps, in the same pass, the completion records (`{ day, hour, task }`, newest first) and creation records (`{ day, task }`), and per day the completions and tracked minutes per label. The breakdowns and the previous period slice the per-day maps as before. A detail is computed only when a mark is selected, by one pass over the records of the window, at most a few thousand; the rows are not read again, so "Dashboard on large accounts" holds. Memory: one array of references per kind, the size of the existing `estimated` and `listed` arrays.

### D7. Accessibility

- The marks stay one roving grid per chart. A mark's accessible name is unchanged; `aria-selected` says it is selected. A tile is a button with its visible name and value as its name, `aria-expanded` and `aria-controls` the details.
- The details are a `section` labelled by its heading, inside a polite live region that announces the heading when it appears. The rows are a list of buttons, at least 44 px tall on touch. Focus stays on the mark when the details appear, so the arrow keys keep exploring and the details follow; Tab moves into them.
- Escape in the chart clears the selection (and the tooltip, as today). The close button returns focus to the mark or tile.
- The breakdown control is a `SegmentedControl` (radio group). The tick is not colour alone: it is a shape, named in the legend and in words in the tooltip and the table.
- Hit targets stay at least 24 × 24 px; heatmap cells grow, never shrink.
- Light and dark: every colour is a token; the shapes use `chart-base`, the sequential steps and the border tones, measured as today.

### D8. Phone

The phone screens draw the shared Statistics screen. At 390 px the content is one column; the well's padding is 8 px so cards keep their width; tiles stay two per row; details stack under their chart. `web/src/phone` is not edited, and the phone tests must pass unchanged.

### D9. Interface budget

- Rows of chrome: unchanged (the header is untouched; the well is content).
- Task properties, sidebar destinations, shortcuts: unchanged.
- Vertical scroll regions: unchanged, one. The details grow the page; nothing scrolls inside them.

### Data model, size and memory

No data model change: no entity, field or op. No dependency. The Statistics chunk, which loads lazily, grows by a few KB; the first-load budget is unaffected. Runtime memory grows by the record arrays (D6).

## Risks / Trade-offs

- [Labels sum to more than the total] → The panel's summary and the guide say a task counts once per label.
- [A grid row stretches to its tallest card, so a short card has space below] → Cards fill the row's height, so a row reads as one band, and the cells of a row are chosen to be of similar height (charts beside charts, the two short lists stacked).
- [The details of a busy year are long] → Ten rows first, then "Show more"; the export holds the full record.
- [Tiles become buttons: one more Tab stop each] → Three stops, after the period chooser and before the list, in reading order.

## Migration Plan

Nothing stored changes beyond a new device convenience (`ot.stats.breakdown`), read with a fallback to Projects. Rolling back drops the layout, the shapes, the details and the label breakdown.

## Open Questions

- A resting card shadow (D2) would need a design-system decision for every card; the owner may want it.
