## 1. Design

- [ ] 1.1 Proposal stories `Proposals/ask-before-completing-subtasks` (A: The question, B: The question with the subtasks, The setting, The complete link) in `web/src/proposals/ask-before-completing-subtasks.stories.tsx`; `make proposal-shots NAME=ask-before-completing-subtasks` writes them at 1280 and 390 px, light and dark; the maintainer's choice is recorded in `design.md` D3 (`npm test -- proposals.test.ts` passes)

## 2. Web app

- [ ] 2.1 With `ask`, completing one task with open descendants asks first, from a row, a key, the swipe, the panel and the palette; "Complete all", "Only this task" and "Cancel" write what the spec says, offline too; one Undo reverses an answer; Cancel ends no time entry (`npm test`, a new `askSubtasks.test.tsx`)
- [ ] 2.2 A selection asks once; the number is what "Complete all" adds: the mixed selection of the spec gives 1, and the number follows a subtask added while the question is open (same test)
- [ ] 2.3 No question without open descendants, on reopening, on a repeating task that moves on, or with another value of the preference (same test)
- [ ] 2.4 "Complete this occurrence" asks when it ends the series and not when the series moves on (`occurrenceActions` test)
- [ ] 2.5 A card dropped on a column whose rule completes it asks; an answer writes the whole rule in one batch, Cancel writes nothing and the card returns (`dropOnPanel` test and the board's drop test)
- [ ] 2.6 A complete link shows the question in its own dialog, with no second dialog; without open subtasks, or with another value, it is unchanged (`completeLink` test)
- [ ] 2.7 Close the day: the tick on the Done step asks; "Close the day" with a task decided as done asks once, Cancel keeps the step and the decisions, an answer writes one batch with one Undo (`closeDay` tests)
- [ ] 2.8 With `ask`, the paths that do not ask complete the open subtasks: `shellActions`, `lib/intents`, `seriesRepair`, the on-device assistant (their existing tests, one case each)
- [ ] 2.9 Keyboard only: the focus opens on "Only this task", Enter keeps the subtasks, Escape cancels and the focus returns to the control that asked; a bottom sheet at 360 px (the pattern of `web/src/ui/overlay/dialogSheet.test.tsx`)
- [ ] 2.10 Settings → General → Tasks offers the three choices as a `RadioGroup` and writes empty, `keep` and `ask`; a client that only knows the switch shows `ask` as on (`tasksSettings.test.tsx`)
- [ ] 2.11 The new strings in every catalogue, the question with its plural forms (`make i18n-check`)
- [ ] 2.12 The dialog is in `scripts/ux-audit/screens.json` and passes the accessibility gate (`make build && A11Y_ONLY=1 WIDTHS=360,1280 LANGS=en node scripts/ux-audit/tour.mjs`); `node scripts/accessibility-statement.mjs` adds it to the statement
- [ ] 2.13 `npm test` and `npm run build` in web/; `make bundle-budget` stays inside the budget
- [ ] 2.14 After "Cancel", Triage keeps the task, Focus its running session and the calendar its selection (`askSubtasks.test.tsx`)

## 3. Server

- [ ] 3.1 `GET /api/v1/me` reports `complete_subtasks` (`complete` for an empty or unknown value), also to a workspace-limited token; `keep_open_subtasks` is true only for `keep`; the v1 surface snapshot `internal/httpapi/testdata/v1_surface.json` updated (`go test ./...`)
- [ ] 3.2 With `ask`, the agent tools, rules, routines, public links, task pages and `ot done` complete the open subtasks (`go test ./...`, one case each in `internal/agenttools`, `internal/rules`, `internal/cli` and `internal/httpapi`)
- [ ] 3.3 The comment on `complete_subtasks` in `internal/sync/ops.go` names `ask`; the generated op schema is unchanged (`go test ./internal/sync`)

## 4. Docs and checks

- [ ] 4.1 `docs/keep-open-subtasks.md` describes the three choices and says where the question is asked and where it is not, with a new screenshot; `docs/api.md` lists the member; the fragment `changelog.d/Added/ask-before-completing-subtasks.md` (`make docs-check`)
- [ ] 4.2 Before and after screenshots of the setting, the dialog and the complete link at 1280 and 390 px, light and dark (`make shots`), attached to the pull request
- [ ] 4.3 `make docs` after the tasks are ticked; `make check` before the last one is marked done
