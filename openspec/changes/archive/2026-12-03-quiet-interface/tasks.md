## 1. Printed keyboard instructions

- [x] 1.1 Month, Plan, Quarter and Year: the sentence under the grid removed; verified by the `month` and `plan` shots at 1280 and 390 px
- [x] 1.2 Timeline: the hint between the toolbar and the grid removed (the read-only line stays); verified by `npx vitest run src/app/timelineView.test.tsx` and the `timeline` shot
- [x] 1.3 Daily check: the sentence about `f`, `c` and Enter removed; verified by the `review-daily` shot at 1280 and 390 px
- [x] 1.4 Label and assignee pickers: the hint line and the `hint` prop removed; Inbox's Process button without its `P` keycap; verified by the `inbox:label-picker` and `inbox` shots
- [x] 1.5 Command palette: the prefix sentence removed from the footer; verified by `npx vitest run src/app/palette` and the `inbox:command-palette` shot
- [x] 1.6 `tickTwo` ticks by touch on a touch-only device; verified by the `inbox:bulk-actions-menu` shot at 390 px showing no badge

## 2. Taglines and helper lines

- [x] 2.1 Filter: the syntax sheet and the root group's empty sentence removed; verified by `npx vitest run src/app/filter` and the `filter` shot
- [x] 2.2 Trash, Updates and All projects: the lead lines and the footnote removed; verified by `npx vitest run src/app/projectsView.test.tsx` and the `trash`, `updates` and `projects` shots
- [x] 2.3 Statistics: the three helper lines removed; verified by `npx vitest run src/app/review` and the `stats` shot
- [x] 2.4 Share dialog: the three explanation paragraphs removed, Help kept; verified by the `project:share` shot
- [x] 2.5 Assistant: the watermark, the second greeting line, the explanation, the visible "Start from a skill" label and the model line removed; verified by `npx vitest run src/app/askEntry.test.tsx src/app/assistantSurface.test.tsx` and the `ask` and `inbox:assistant` shots

## 3. Catalogs, docs and checks

- [x] 3.1 The 36 removed messages leave every catalog and `messages.json`; verified by `make i18n-check`
- [x] 3.2 `docs/search.md` and `docs/filters.md` describe the new palette footer and empty filter; verified by `make docs && make docs-check`
- [x] 3.3 `openspec validate quiet-interface --strict`, `make ui-lint`, `make repo-check`, `cd web && npm run typecheck && npm run lint && npm test`
- [x] 3.4 Visual baselines of the changed stories regenerated in CI (`ui-baselines.yml`)
