# Tasks

## 1. The facets

- [x] 1.1 `facetsOf` gets a `labels` facet and a `tracked` part on How; `Facets.tsx` draws the Labels line after How only with a label, and the tracked part as a button while time tracking is on and there is time (design D5). Verify: `npx vitest run src/app/task-detail/facets.test.tsx` with "Full task reads as four lines" updated, "Labels on their own line", "Tracked time on the How line", "Time tracking off: no tracked part"; `src/app/task-detail/priority.test.tsx` passes.

## 2. The timeline

- [x] 2.1 `TaskTimeline.tsx`: comments and activity merged oldest first, the creation first, comment events dropped where the thread is shown, runs from `ActivityTab`'s component, threads from `CommentsTab`'s, the composer under it (D1, D2). Verify: new `src/app/task-detail/taskTimeline.test.tsx`: "Comments among changes", "A burst of changes", "Offline" (pending marks), "Bob's comment once, as its thread"; `commentsTab.test.tsx` and `activityTab.test.tsx` rewritten against the timeline with no lost case.
  Done: `taskTimeline.test.tsx` (17 cases incl. the four named); `activityTab.test.tsx` keeps the run cases on `RunItem` and moves the local-storage ones onto the timeline; `commentsTab.test.tsx` passes unchanged (CommentsView gained a `layout` hook). "Load older activity" on an empty view is covered by "Older entries".
- [x] 2.2 "Show older" at the top, anchored on the first visible entry (D1). Verify: the test "Older entries" with `fetchActivity` mocked; in Chromium on the seeded preview the entry in view does not move when older entries load.
  Done in jsdom ("Older entries": loaded above the first entry). Not checked in Chromium on the seeded preview: its tasks hold their creation on the device, so "Show older" is not offered there (it is hidden once the creation is shown).
- [x] 2.3 The heading "Activity" and the All and Comments filter, remembered as `ot.taskTimeline`, pinned under the header (D3). Verify: tests "Comments only", "By keyboard"; `pinnedFooterScroll.test.tsx` rewritten as "Pinned while reading"; `conversationTabs.test.tsx` replaced by these.
  Done: "Comments only", "By keyboard", "Pinned while reading" in `taskTimeline.test.tsx`; `conversationTabs.test.tsx` removed. `pinnedFooterScroll.test.tsx` passes unchanged (it tests the composer, issue 1689).
- [x] 2.4 `ot.taskTab` read once and removed (D6). Verify: a test "a stored comments tab becomes the Comments filter, then the key is gone".
  Done: "a stored comments tab becomes the Comments filter, then the key is gone".
- [x] 2.5 The panel, the page and the phone use `TaskTimeline`. Verify: `taskDetail.test.tsx`, `taskPagePanel.test.tsx`, `src/app/taskPage.test.tsx`, `src/phone` task page tests and `panelProportions.test.tsx` pass with the tab assertions replaced by timeline assertions; `notes.test.tsx` "Properties first in the panel" passes unchanged in meaning (the timeline after the note).
  Done: 615 tests in task-detail, the task page, phone, budget and review pass; `panelProportions` "tabs that fit" became "the timeline bar in the panel".

## 3. Version history and Time entries

- [x] 3.1 `TaskActionsMenu` items Version history and Time entries (time tracking on); each a `Dialog` (bottom sheet on a phone) holding `HistoryTab` or `TimeTab`, focus returned on close (D4). Verify: tests "Restore from Version history", "Time entries without tracked time", "Time tracking off", "Escape"; `historyTab.test.tsx` and `timeTab.test.tsx` pass inside the dialog.
  Done: `taskTimeline.test.tsx` and `facets.test.tsx` "the task dialogs"; `historyTab.test.tsx` and `timeTab.test.tsx` pass, the Time keyboard case inside the dialog.
- [x] 3.2 `openTaskTime(id)` replaces `openTaskOnTab(id, 'time')`; Statistics' time entries use it. Verify: the Statistics tests for "Time entries list" (the task opens with Time entries open, Back returns to Statistics with focus on the row).
  Done: `statsEntries.test.tsx` 14 passed.
- [x] 3.3 `Shift+C` closes either dialog, scrolls the timeline to its end and focuses the composer. Verify: `composerControls.test.tsx` "Shortcut to the composer" with Version history open.
  Done: "Shortcut to the composer" lives in `taskTimeline.test.tsx` (Shift+C opts into dialogs and ignores any dialog but the task's own).
- [x] 3.4 The palette command "Version history" for the selected task. Verify: a command palette test; the `?` sheet lists it, generated from the registry (`make docs-check`).
  Done: `registry.test.tsx` "Version history"; `palette.test.tsx` read-only commands; `make docs-check` ok.

## 4. Audit, stories and budget

- [x] 4.1 `scripts/ux-audit/screens.json`: `panel-comments` and `panel-activity` become the timeline's two filters, `panel-history` and `panel-time` open the dialogs from the menu. Verify: `make ux-audit ONLY=panel-comments,panel-activity,panel-history,panel-time`.
  Done: `make ux-audit ONLY=panel-comments,panel-activity,panel-history,panel-time`: 24 captures, no NAV once the filter steps dismiss the seeded reminder toast that covered the filter at 360 px; the M7 notes left are list rows behind the panel.
- [x] 4.2 Stories `Task/Panel` (`panel.stories.tsx`), `comments.stories.tsx`, `activity.stories.tsx`, `history.stories.tsx` show the timeline and the dialogs. Verify: `make ui-lint`; looked at in light, dark and RTL.
  Done: stories show the timeline bar, the runs as the timeline draws them and Time entries in its dialog; `make ui-lint` ok. Not opened in Storybook in RTL.
- [x] 4.3 Interface budget. Verify: `npx vitest run src/app/budget.test.tsx` passes; an empty task in the panel shows no more default items than before (counted in a new assertion on `[data-task-panel] [data-facet]`).
  Done: `budget.test.tsx` 20 passed with the new panel assertion (Where, When, How only).

## 5. Docs and checks

- [x] 5.1 `docs/interface-guide.md` (the task page), `docs/comments-and-activity.md`, `docs/task-history.md`, `docs/time-tracking.md`, `docs/task-panel.md`, `docs/keyboard.md`, `docs/public-links.md`. Verify: `make docs` and `make docs-check`; `grep -rn "Time tab\|History tab\|Activity tab\|Comments tab" docs` finds only the changelog and the roadmap's history.
  Done: `make docs`, `make docs-check` ok; the grep finds nothing outside the changelog and roadmap.
- [x] 5.2 Translations: "Version history", "Time entries", "{duration} tracked", the filter's "All" and "Comments" reuse existing strings where they exist. Verify: `node scripts/i18n/extract.mjs --write` and `node scripts/i18n-check.mjs`.
  Done: `i18n-check` ok; 8 new strings in 13 languages, 14 retired ones removed.
- [x] 5.3 Shots before and after: `make shots SCREENS=inbox:task-detail,task-page WIDTHS=1280,768,390` in light and dark; an independent look with the `ui-reviewer` agent. Verify: its findings fixed or recorded here.
  After shots only (`inbox:task-detail`, `project:task-history` at 1280/768/390, light and dark); no before set. ui-reviewer: fixed the filled band behind the page's Activity heading. Recorded, not changed here: the filter shows with nothing to filter and the count repeats the comments (the spec asks for both); "You" and a Y avatar beside "Ada Lovelace", "API" in Version history; a change row's kind icon puts its text on another edge than a comment's; "+ Add" under the label chip and placeholder lines on the panel; the composer's gap on the page and the reminder toast over it; four clock-like icons in the task menu and Help not last; three dividers above Activity with an empty Subtasks box; long addresses in comments not shortened.
- [x] 5.4 Accessibility: `A11Y_ONLY=1 node scripts/ux-audit/tour.mjs` on the panel and the page. Verify: no new finding.
  Done: `A11Y_ONLY=1` tour on task-detail and the four panel screens: 24 captures, 0 findings.
- [ ] 5.5 `npm test` and `npm run build` in `web/`, `node scripts/bundle-budget.mjs`, `make ui-lint`, `make check`. Verify: all pass.
  Open until the archive. Run: `npm run build`, `npm run lint` (knip clean), `node scripts/bundle-budget.mjs` (entry 356.6 of 360 KB gzip), `make ui-lint`, `make ci-checks` (passes but for the AUR package test, which fails on macOS where bash finds /usr/bin/PKGBUILD); the area tests (1336 passed). Not run locally: the whole `npm test` and `make check`; CI runs them.
- [x] 5.6 Changelog fragment `changelog.d/Changed/task-panel-timeline.md` and a row in ROADMAP.md under "UX polish (2026-11 feedback)". Verify: `node --test scripts/repo-checks.test.mjs`.
  Done: `node --test scripts/repo-checks.test.mjs` 133 passed.

## 6. Alignment with click-selects-title

- [x] 6.1 After `click-selects-title` archives, add `web-app` "Task details in a side panel" to this change's delta with its two "Comments tab" scenarios naming the timeline and the composer. Verify: `openspec validate task-panel-timeline --strict` and `grep -n "Comments tab" openspec/specs/web-app/spec.md` finds nothing after this change archives.
  Done: `make openspec-validate` 226 passed.

## Workflow follow-up

- Land after `click-selects-title`.
- Archive with `/opsx:archive` after the pull request merges; `openspec validate --all --strict` passes after archiving.
