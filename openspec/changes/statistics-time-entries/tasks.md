# Tasks

Frontend tasks also run `npm test` and `npm run build` in `web/` before they are ticked. No backend code changes. Task 6.1 runs `go test ./...` through `make check`.

## 1. The Today period

- [ ] 1.1 `web/src/lib/stats.ts`: `'today'` in `PeriodKind` and first in `PERIOD_KINDS`, labelled with the existing "Today" message; `periodFor('today')` is the logical day (`unit: 'day'`), and `comparisonOf` gives yesterday. Verify: `npx vitest run src/lib/stats.test.ts` with cases for today at 02:00 with a 04:00 day start (still yesterday's logical day), the comparison with yesterday, and the other periods unchanged.
- [ ] 1.2 `StatsView.tsx`: `versus('today')` reads "vs yesterday", and Keeping up for today is one sentence ("{done} completed and {created} created today.") with no chart and no Show as table. Verify: `npx vitest run src/app/review/statsView.test.tsx` (tile comparison wording and arrow; Keeping up as a sentence; the other panels render for one day).
- [ ] 1.3 `PeriodChooser` with six options: re-measure `PERIOD_ROW_REM` with six names in the longest locale and record the measurement in its comment. Verify: `statsView.test.tsx` (Today first in the radio group and in the phone menu; ArrowDown from This week chooses This month; a narrow column shows the button) and a browser check at 768, 1024 and 1280 px in English, French, German and Italian showing no cut name and one header row.
- [ ] 1.4 Export with Today: no code change expected in `timeExport.ts`; add a test. Verify: `npx vitest run src/app/review/statsTime.test.tsx` (Today exports `time-entries-<today>-<today>.csv` with today's entries only, the running one with an empty end, and no request).
- [ ] 1.5 `docs/statistics.md`: Today in the list of periods, compared with yesterday, and the export of the chosen period. Verify: `make docs` and `make docs-check`.

## 2. The time entries list

- [ ] 2.1 `web/src/lib/dashboard.ts`: `buildModel` keeps the counted own entries (rows) sorted once newest first by `(started_at desc, id)`, and `dashboardOf` slices them by the period's day range. Verify: `npx vitest run src/lib/dashboard.test.ts` (own entries only, trashed task and trashed project left out, an entry across midnight on the day it started, order with equal starts, and a period change that does not re-read the rows; the existing "large account" case extended with 5,000 entries over a year).
- [ ] 2.2 Extract `EntryLine` (duration, optional day, `start–end` or `–now`, note) from `TimeTab.tsx`'s `EntryRow`, used by the Time tab. Verify: `npx vitest run src/app/task-detail/timeTab.test.tsx` and `src/app/timeTracking.test.tsx` pass unchanged, and the Time tab's story screenshot does not change (see 5.3).
- [ ] 2.3 `TimeEntries` panel in `StatsView.tsx`, directly under the tiles, full width: rows as links to `/task/<id>` with `data-task-id`, title and duration on the first line, the day (multi-day periods only), span and note on the second; the ten newest rows, then "Show 50 more"; the panel left out with no entries in the period; "Show more" reset on a period change. Verify: `statsView.test.tsx` (order, wording for a running entry, no day on Today, day on This week, other members' entries absent, the cap and Show more, no panel when empty, the list updating when an entry row changes in the local database).
- [ ] 2.4 Running entries count up: rows use the `now` that `StatsView` already ticks. Verify: a fake-timer test in `statsView.test.tsx` showing 25m becoming 26m after a minute, with no `aria-live` on the row.
- [ ] 2.5 Accessibility: a labelled `section`, a `ul` named "Time entries", each link's name in reading order with "running" for a running entry, `touch-target` rows, and focus kept on "Show more". Verify: `statsView.test.tsx` with axe (`axe-core`) on Today and This year, plus a screen reader pass in 6.2.
- [ ] 2.6 Encrypted account: the list shows decrypted titles and notes from local rows and the placeholder for an undecryptable note. Verify: a case in `statsView.test.tsx` using the e2ee test helpers, asserting no request is made.
- [ ] 2.7 `docs/statistics.md`: the Time entries list under the tiles (what it lists, newest first, Show more, opening a row's Time tab to correct it), with no new screenshot caption beyond the updated alt text. Verify: `make docs` and `make docs-check`.

## 3. Opening a row on the Time tab

- [ ] 3.1 `ConversationTabs.tsx`: export `openTaskOnTab(id, tab)`, which writes the remembered tab and calls `openTaskPanel(id)`. Verify: `npx vitest run src/app/task-detail/conversationTabs.test.tsx`: after `openTaskOnTab(id, 'time')` the task shows its Time tab, and with Time tracking switched off it shows Comments.
- [ ] 3.2 Statistics rows call `openTaskOnTab(entry.task_id, 'time')` on activation, and a modified click (new tab) follows the plain `href`. Verify: `statsView.test.tsx` (click opens the Time tab; Ctrl/Cmd-click is not intercepted).
- [ ] 3.3 Editing through the opened Time tab updates the list. Verify: a test that opens a row, edits the entry's end through the Time tab (`updateTimeEntry`), goes back, and sees the new duration in the row, while offline (no request).
- [ ] 3.4 Return: the task page's back returns to `/stats` on the same period with the row in view and focused. Verify: a test with the router (`/stats?period=today` → task page → back) asserting the period, `document.activeElement` on the row, and the scroll restored.

## 4. Today's header link and `/stats?period=`

- [ ] 4.1 `router.ts`: `{ view: 'stats'; period? }` ↔ `/stats?period=<kind>`, with unknown values parsed to no period. Verify: `npx vitest run src/app/router.test.ts` (round-trip for each kind, unknown value, no value).
- [ ] 4.2 `StatsView`: use `route.period ?? readPeriod()` without writing it; choosing a period writes the device value and replaces the address with `/stats`. Verify: `statsView.test.tsx` (the remembered This month untouched after opening `?period=today`; choosing This week stores it and the address reads `/stats`; `?period=fortnight` opens the remembered period).
- [ ] 4.3 `lib/time.ts` `dayTotalsParts` and `useListScreen.tsx`: Today's meta as nodes, with the tracked half as an underlined in-app link to `/stats?period=today`, a 44 px touch hit area that does not move the line, and no link when nothing is tracked or Time tracking is off. Verify: `npx vitest run src/app/timeTracking.test.tsx` (the link's name and `href`, no link with 0m, none with the feature off, Enter opens Statistics on Today with focus on its heading), a 390 px case in `src/app` showing the link in the phone header's lead line and navigating, and `src/phone/phoneListParts.test.tsx` passing unchanged.
- [ ] 4.4 `docs/time-tracking.md`: Today's header total opens Statistics on Today, the list shows today's entries, and Export covers Today. Verify: `make docs` and `make docs-check`.

## 5. Strings, screenshots and release notes

- [ ] 5.1 New strings in the catalog ("vs yesterday", the one-day Keeping up sentence, "Show {n} more", the row's accessible name). Verify: `node scripts/i18n-check.mjs` and `npm run build` in `web/`.
- [ ] 5.2 Stories: in `web/src/app/review.stories.tsx`, add Statistics on Today with entries (one running) and give This year a long entry list. Verify: `npm run build-storybook` in `web/`.
- [ ] 5.3 Re-baseline the UI screenshots of "Screens/Review and statistics" and of the task panel's Time tab, which should be unchanged. Verify: `make ui-baselines`, or the "UI baselines" workflow on the branch, with the artifact committed.
- [ ] 5.4 Regenerate the guide's Statistics screenshots and update their alt text. Verify: `make docs-screenshots` updates `docs/images/stats-light.webp` and `stats-dark.webp`, and `make docs-check` passes.
- [ ] 5.5 Changelog fragment `changelog.d/Added/statistics-time-entries.md` (the list, Today, the header link). Verify: `node --test scripts/repo-checks.test.mjs`.
- [ ] 5.6 Move the `ROADMAP.md` row for `statistics-time-entries` from Next to Now once building starts. Verify: `make docs`.

## 6. Checks across the change

- [ ] 6.1 Full check. Verify: `make check` (includes `go test ./...`, `npm test`, the bundle budget and `make openspec-validate`).
- [ ] 6.2 In the built app with the layout check's seed, at 360, 390, 768 and 1280 px, light and dark: Today header → Statistics on Today → a row → Time tab → edit → back, by mouse, keyboard and touch; a screen reader pass (VoiceOver or NVDA) over the list and the header link; offline via devtools. Verify: `ONLY=stats,today WIDTHS=360,1280 node scripts/ux-audit/tour.mjs` reports no finding, plus screenshots in the pull request.
- [ ] 6.3 Large account: This year with 20,000 tasks and 5,000 entries. Verify: the period change stays responsive (no long task over 200 ms in the performance panel) and the DOM holds at most the shown rows.
