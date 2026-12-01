# Design

## Context

See proposal.md for the motivation. The pieces this change builds on:

- **Statistics** (`web/src/app/review/StatsView.tsx`, route `/stats`, `g Shift+S`). `StatsView` reads the live rows (`useAllTaskRows`, `useLiveEntries`, `useMinuteNow`) and passes them to `StatsContent`. That component builds one model with `buildModel` (`web/src/lib/dashboard.ts`) and slices it per period with `dashboardOf`, so a period change never re-reads rows (statistics "Dashboard on large accounts"). `buildModel` already walks the user's own entries on live tasks (`e.user_id === me`, trashed tasks and projects left out) and keeps `{ day, taskId, minutes }` per entry for the Tracked tile and "Where does my time go?".
- **The period chooser** is `PeriodChooser` in the same file. From 768 px it is a `SegmentedControl` radio group. Below 768 px, or in a column narrower than `PERIOD_ROW_REM` (51 rem, measured for French with five options), it is a `Menu` button with radio items. Periods are `PERIOD_KINDS` / `PERIOD_LABELS` / `periodFor` / `comparisonOf` in `web/src/lib/stats.ts`. The chosen period is a device convenience (`ot.stats.period`, `readEnum`).
- **Export** is `useTimeExport` (`web/src/app/review/timeExport.ts`). It runs `toCSV` over `periodFor(period, …)`, so any new period kind is exported with no further change.
- **The Time tab** is `TimeTab` (`web/src/app/task-detail/TimeTab.tsx`). Its `EntryRow` draws the duration, `formatDate(day, 'compact') · 09:00–10:15` (or `–now`), the author in a shared project, the inverted-range warning and the note, plus the own-entry menu (Edit, Delete). The tab a task opens on is the device-remembered `readTaskTab()` (`ConversationTabs.tsx`, `writeTaskTab` is private). Tasks open with `openTaskPanel(id)` (`web/src/app/panel.ts`): as the task's page, as a sheet on a split page from 600 px, or docked.
- **Today's header** is built in `useListScreen.tsx`. `todayMeta` is a string joined with ` · ` from the date, the away notice, the closed list's count and `dayTotalsText(planned, tracked)` (`web/src/lib/time.ts`), fed by `useDayTotals`. `useWithMethod` already accepts a `ReactNode`. The phone screens draw the same `meta` in `PhonePageHeader` (`data-phone-summary`) as given, so a node there needs no phone code.

## Goals / Non-Goals

**Goals:** see a day's (or any period's) own entries in one list and get to any of them in one activation; Today as a period everywhere the period applies (tiles, panels, export); one tap from Today's header to that list; no new page, route on the server, op, field, dependency, shortcut or sidebar entry; nothing changed in `web/src/phone`.

**Non-Goals:** editing in the list; other members' entries; custom ranges; a per-hour chart for Today; changing what the CSV contains (see Open questions).

## Decisions

### D1. The list lives in Statistics, not on a Time page

The owner set the direction, and the alternatives were weighed against it.

- **Statistics gains the list (chosen).** Statistics already counts these entries (Tracked tile, "Where does my time go?") and already exports them. The list is the detail behind a number already on screen, in the period the user already chose. One place shows, corrects (through the Time tab) and downloads time.
- **A separate Time page (`/time`) (rejected).** It would need its own period chooser, export, empty state, docs and sidebar or More entry. That breaks the sidebar budget direction (at most 6 primary destinations), and it would hold the same entries under a second definition that could drift from the Tracked tile's. Two places to look for time is worse for users, and a second screen to keep in step with Statistics is worse for developers and agents.
- **An expandable list inside Today (rejected).** Today is a task list. A second kind of row (entries, not tasks) under or above it adds a row of chrome above the list's first item (budget: 2) or a second list on the screen. It would only cover today too, while the reporter's correction workflow applies to any day.
- **A popover from the tracked total (rejected).** It is quick for today, but its content is a long, scrolling list with links inside a popover, which is awkward by keyboard and on a phone. It also duplicates the Statistics list for one period.

### D2. Where the list sits: one flat panel under the tiles, full width

The list is a flat panel (`ui-section-flat ui-panel-flat`, heading "Time entries"), the first thing after the tiles and before the chart grid. It spans both columns from 1024 px.

- It sits "under the Tracked tile", as the owner asked, and on Today, the period the issue is about, it is the first thing after the numbers, on a phone too.
- A cell in the two-column grid was rejected. "A year of done tasks" spans both columns, so a list cell would either leave a hole or move the existing panels around. A list of up to ten rows beside a six-bar chart also makes uneven rows.
- With no entries in the period the panel is left out entirely, not collapsed to a line. The Tracked tile already reads `0m` with "your own time entries", so a second "nothing tracked" line would only repeat it, and accounts that never track would see it on every period. This is the one panel that is left out rather than collapsed, so the spec says so explicitly.

### D3. What a row shows, and the shared entry line

A row is one `<a href="/task/<id>">` (the address works when opened in a new tab and reads as a link). Its click handler opens the task on the Time tab (D4). The row has two lines:

1. The task's title (truncated to one line) and, at the end, the duration in tabular figures.
2. In the muted tone: the day (only when the period spans more than one day), `09:00–10:15` or `14:05–now`, then the note on the same line, truncated, with `user-text`.

How an entry reads (its duration, its compact day, `09:00–10:15` or `14:05–now`, and the spoken duration) moves out of `TimeTab.tsx`'s `EntryRow` into a shared `entryParts(entry, now, dateTimePrefs)` in `task-detail/EntryLine.tsx`. The Time tab's row keeps its avatar, author, warning and menu around it, and its output is unchanged. The Statistics row lays the same parts out on its own two lines. This reuses the clock format, the `–now` wording and the duration formatting instead of copying them, so the Time tab and the list cannot drift apart.

No project name and no author (the owner confirmed this on review): the list is the user's own entries, and the title is what the user recognises. The project is one activation away, and dropping it keeps each row to two lines on a phone.

### D4. Opening a task on the Time tab

A small module, `task-detail/taskTab.ts`, holds the remembered tab (`readTaskTab` and `writeTaskTab`, moved out of `ConversationTabs.tsx`) and `openTaskOnTab(id, 'time')`. Keeping it free of components means Statistics imports it without pulling the task panel into its chunk. `openTaskOnTab` sets a one-shot override for that task, `{ id, tab }`, without writing the remembered tab (`ot.taskTab`). It then calls `openTaskPanel(id)`, the one way to open a task, so the task opens as it would from any row on that screen size: as the task's page on Statistics, which keeps no split. The tab area that mounts for that task opens on the override and uses it up. A tab area that is already showing (a docked task that stays mounted) switches at once and uses it up the same way. The next task the user opens anywhere else shows the tab they last chose themselves.

Rejected, after review: writing the remembered tab, as if the user had clicked Time. Opening from Statistics would then quietly change where every later task opens, which is a leak from one screen into all the others.

Rejected: a `?tab=time` query on `/task/<id>`. It is a second way to choose the tab that would have to be kept in step with the remembered one, plus a router change for the task page. The remembered tab already does the job.

If the task's workspace has Time tracking switched off, `ConversationTabs` already falls back to Comments. The list still shows the entry, since Statistics counts it.

Returning: `openTaskPage` records the address the page was opened from (`taskTrail`, including `?period=` when present), so the task page's back, the browser's Back and the system gesture all return to Statistics on the same period. `settleTrail` restores the scroll and brings the row carrying `data-task-id` into view. Moving focus back to the row is new. Activating a row remembers in memory which entry was opened, how many rows were shown and from which address. Statistics honours that only when `taskTrail` reports that this render is the return to that same address (`returningTo`, read while the page renders, before the shell settles the trail), and drops it once the screen is up, used or not. On such a return the heading does not take focus: the list shows as many rows as before and focuses the entry once it has rendered, so nothing depends on which effect runs first. If the entry is gone, the heading takes focus. Leaving the task some other way (the sidebar, a link) and coming back later opens Statistics as usual: the heading focused and ten rows. Tests pin both (task 3.4).

### D5. Long periods: a cap with "Show more", not virtualisation

A year can hold thousands of entries (the dashboard budget is 5,000). Options:

- **Virtualise the list (rejected).** There is no virtualisation library in `web/package.json`, and adding one costs bundle budget for one panel. A virtual list needs its own scroller or measurements of the page scroller. A second vertical scroller breaks "one vertical scroller" (statistics "Statistics screen") and adds a scroll region to the budget. Row heights vary with notes, and screen readers and find-in-page lose the rows that are not rendered.
- **Cap and page (chosen).** The panel renders the ten newest rows and a "Show more" button that adds 50 rows each time. Ten covers a typical day completely, and the panel stays about the height of a chart panel on longer periods. The DOM stays small: 5,000 entries means at most the rows the user asked for. "Show more" is reset when the period changes. The complete record of a long period is the CSV export, one menu away.
- The derivation stays inside the model's one pass. `buildModel` keeps, per counted entry, the row itself (`TimeEntry`) beside the `{ day, taskId, minutes }` it already keeps, sorted once, newest first. `dashboardOf` slices the sorted array by the period's day range (two binary searches), so a period change does not re-read rows or re-sort, as "Dashboard on large accounts" requires. The running entry's minutes come from `now`, which `StatsView` already ticks per minute only while something runs (`useMinuteNow`).

### D6. The Today period

- `PeriodKind` gains `'today'`, first in `PERIOD_KINDS`. Its label reuses the existing "Today" message. `periodFor('today', today)` is `{ start: today, end: today, unit: 'day' }`, with `today` the logical day (`useToday`), so the day start applies exactly as for every other period. `comparisonOf` for today is yesterday, the same rule as "the same number of days from the start of the previous unit". The wording is "vs yesterday".
- The default stays This week, and the remembered period still decides the screen's period. Making Today the default was rejected: it changes what every existing user sees on opening Statistics, and the issue's flow arrives through the Today header link anyway (D7).
- **Keeping up with one day** is one point per line, which says nothing as a chart. For today the panel states the counts in one sentence ("4 completed and 2 created today.") with no chart and no Show as table. A per-hour chart was rejected: completions per hour already exist in "When do I get things done?", and creations are not kept per hour.
- The other panels work unchanged on one day. "When do I get things done?" shows one weekday row, "Estimates" usually collapses (fewer than three tasks), and the heatmap ignores the period.
- **The header's width.** Six names need more room than five. The radio group's columns are equal, so its width is six times its longest name. Measured in Chromium, the French group is 53.3 rem (Italian 52.7, English 35.1). With the page's padding and the menu, `PERIOD_ROW_REM` goes from 51 to 58 rem. Below it the existing button-and-menu form is used, so no name is cut at any width. The measurement is in the constant's comment, as before.
- **The phone menu opens on its first item**, Today, as every menu does. Choosing This month from This week by keyboard is therefore Enter, ArrowDown twice and Enter; the spec scenario says so.

### D7. Today's header link and `/stats?period=`

- The route becomes `{ view: 'stats'; period?: DashboardPeriod }` ↔ `/stats?period=today` (`router.ts`). Like `/stats`, it is a client route of the app shell behind the session: no server route is added, and a signed-out browser gets the sign-in screen. An unknown value parses to no period. `StatsView` uses `route.period ?? readPeriod()` and does not write it. Choosing a period writes the device value as today and navigates with `replace` to `/stats`, so Back from Statistics still goes to Today and never through a chain of periods. Not remembering the address's period means following the link does not quietly change what the sidebar's Statistics opens on.
- `dayTotalsText` is split: `dayTotalsParts(planned, tracked)` returns the two halves. `useListScreen` builds `todayMeta` as nodes: the same ` · ` separators, and the tracked half wrapped in the app's internal link (`<a href="/stats?period=today">`, client-side navigation on click, as other in-app links do). `textContent` stays "… · 3h planned · 1h 20m tracked", so the phone test that reads the lead line keeps passing unchanged.
- The link is underlined (a subtle, always-visible underline, not colour alone, WCAG 1.4.1) in the lead line's muted tone, with the design system's focus ring. On touch it is an `inline-flex` box at least 44 px tall, so it takes real room in the line and its target overlaps nothing around it. The day pages' lead line and the phone's lead line do not truncate, so nothing clips it.
- **On a phone.** The phone screens draw `meta` in `PhonePageHeader`'s lead line as given, so the link appears there with no phone code. Tapping it navigates to `/stats?period=today`, which the phone screens render with the shared `StatsView` (it is in `phoneAllScreens`). The system back gesture or the browser's back returns to Today, whose scroll the shell keeps. When the page is scrolled, the phone bar shows the title only, so the link is reachable from the top of Today, which is where the totals are read. Nothing in `web/src/phone` changes. A 390 px test in `web/src/app` pins the phone behaviour (tasks 4.3).

### D8. Accessibility

- The panel is a `section` labelled by its heading. The rows are a `ul` with the accessible name "Time entries" (the existing message), one link per row.
- Each link has no `aria-label`: its visible text is its accessible name (WCAG 2.5.3, Label in Name), in the DOM's order, with visually hidden ", " between the parts: "Write the report, 1h 15m, 09:00–10:15, first draft". A running entry adds a visually hidden "running" after its visible "–now" ("Call Mara, 25m, 14:05–now, running"). An earlier `aria-label` with spoken durations and a reordered day failed the workbench's label-content-name-mismatch check, and was dropped.
- The ticking duration is ordinary text, not a live region, so nothing is announced each minute. The sidebar's running indicator already announces start and stop.
- Rows are at least 44 px tall on touch (`touch-target`), and pointer targets are well above 24 × 24 px. The focus ring follows the slipping list's buttons (`focus-visible:outline-focus`).
- "Show more" is a button after the list. Its name says how many more: "Show 50 more", or fewer for the last step. After activation, focus moves to the first row it added, so it never falls to the page when the last step removes the button.
- A task without a title reads "Untitled", the app's fallback, in the row and its name.
- Keyboard order on Statistics stays: heading (focused on open), period chooser, menu, then the list, then the charts. The period chooser remains the first control.

### D9. Phone

The phone screens reuse the shared Statistics screen and the shared Today header, so the phone needs nothing beyond what the shared code does:

- The list stacks under the tiles at full width (one column below 1024 px already).
- Rows are two lines. The title truncates, and the duration stays visible at the end.
- The period menu gains Today first, still one row at 360 px in every language (the button shows one name).
- The Today header link is covered in D7.

`web/src/phone` is not edited. The existing phone tests (`phoneAllScreens`, `phoneListParts` "Today reads the planned and tracked totals") must stay green unchanged, which shows the shared code is enough.

### D10. End-to-end encryption

Notes are encrypted in the op log and on the server, and decrypted on the device into the local rows (the Time tab reads `entry.note` as plaintext). Task titles are the same. The list reads the local rows, so it shows decrypted titles and notes, and the "cannot decrypt" placeholder where the Time tab would. It sends nothing, so no plaintext leaves the device. The device-made CSV is unchanged: it holds decrypted values, while the server's CSV holds `[encrypted]`.

### D11. Offline and sync

Everything here is derived on the device and writes nothing:

- The list, the Today period and the export read local rows with no request.
- The header link is client navigation.
- `/stats?period=` is never sent anywhere beyond the page load the app shell already serves from the service worker.
- Corrections go through the Time tab's existing writes (`updateTimeEntry`, ops per field), which work offline and converge per field.

The list re-renders from the live entry rows, so an edit on this device or a synced one from another device appears without a reload. Synced devices list the same rows because they hold the same rows and sort by `(started_at desc, id)`.

### D12. Interface budget

- **Rows of chrome:** unchanged. Today is an option inside the existing chooser, and the list is content below the tiles, not chrome.
- **Task properties:** not touched.
- **Sidebar destinations:** unchanged. There is no new entry.
- **Vertical scroll regions:** unchanged. The list grows the page's one scroller, and nothing scrolls inside it.
- **Shortcuts:** none added. `g Shift+S` stays.
- **Today's header:** it gains a link inside its existing lead line, with no new row.

### D13. The owner's answers on review

- **The CSV keeps its scope.** "Export time entries" stays as time-tracking "CSV export of entries" defines it: every visible entry of the period, including other members' entries on shared tasks, the same as the server's CSV and `ot time export`. The list shows only the user's own entries, as Statistics counts them. This is a known difference, and `docs/statistics.md` states it. Changing the CSV would also change the server's file.
- **No project on rows.** See D3.
- **A partial today is compared with all of yesterday.** This is the rule every current period already follows (see Risks). The tiles keep neutral colours and words.

### Data model, size and memory

- No data model change: no new entity, field or op, and the op schema is untouched.
- No dependency. The web bundle grows by a few KB of code in the Statistics chunk, which is lazily loaded, and by a little in `useListScreen`. The image size does not change.
- Runtime memory: the model holds references to the entry rows it already walked, one array of pointers, about the size of the existing `entries` array.

## Risks / Trade-offs

- [A partial day is compared with a whole one: at 09:00 "Done 1, −80 % vs yesterday" looks like a fall] → The same rule already applies to this week, month and so on (a current period is compared with the same number of whole days). It is shown in neutral colours and words. A time-of-day comparison would need a different rule for one period, so it was not adopted. The owner accepted the rule (D13).
- [The one-shot tab override is a second, small tab mechanism] → It is one module variable, keyed by the task, used up on the first area that shows it. The remembered tab stays the user's own (D4).
- [Six options do not fit the header in more languages, so more widths show the menu button] → The fallback already exists and is tested per locale. `PERIOD_ROW_REM` is re-measured, and the test for "no period name is cut" covers it.
- [The CSV holds other members' entries on shared tasks while the list shows only the user's] → This is existing behaviour, kept for parity with the server's CSV. The owner accepted it (D13), and the guide says so.
- [The Today header gains a Tab stop before the list] → It is one stop, only when something was tracked today, and it is in the header where it belongs. `j`/`k` list navigation is unaffected.

## Migration Plan

Nothing to migrate: no stored data changes. A device whose remembered period is a value this version does not know still opens on This week (existing `readEnum` fallback). Rolling back removes the list, the period and the link. A device that remembered `today` then opens on This week by the same fallback.

## Open Questions

None. The owner answered the proposal's three questions on review (D13).
