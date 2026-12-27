# Tasks

## 1. Web parser

- [ ] 1.1 Add `SectionRef`, `matchSection` and `sectionMiss` to `web/src/lib/nlp/attributes.ts`, with folded exact/unique-prefix matching, scope and duplicate tie-break; verify with new unit tests in `web/src/lib/nlp/attributes.test.ts` and `cd web && npm test -- nlp`
- [ ] 1.2 Extend `ParseContext` with `sections` and `projectId`, `ParseResult` with `sectionId`, and `parse()` with deferred section resolution, project scoping, first-placement rules, one section chip, the lone `/` and path-text guards; verify with `web/src/lib/nlp/nlp.test.ts` and the exact-result fixtures
- [ ] 1.3 Add `section_id` to `QuickAddInput`/`toTaskInput` and `pastedInputs`; verify a parsed section produces both ids in `web/src/lib/nlp/quickadd.test.ts`
- [ ] 1.4 Add section cases to `web/src/lib/nlp/quickadd.vectors.json`, including a section mixed with `30/12`, `1/2` and `30m/2h`, an Arabic line and a Japanese line, a lone `/` and a path; update `web/src/lib/nlp/vectors.test.ts` to compare `sectionId`; verify `cd web && npm test -- nlp` passes
- [ ] 1.5 Export the new types from `web/src/lib/nlp/index.ts`; verify `cd web && npm run build` type-checks

## 2. Go parser

- [ ] 2.1 Add `Section` and `ProjectID` to `internal/quickadd.Context`, `SectionID` to `Result`, and section matching/deferred resolution to `internal/quickadd/attributes.go` and `parse.go`; verify against the shared vectors with `go test ./internal/quickadd`
- [ ] 2.2 Add the one `section` mark and update `internal/quickadd/vectors_test.go`; verify `go test ./internal/quickadd`
- [ ] 2.3 Run the shared vectors through both parsers with the new cases; verify `go test ./internal/quickadd` and `cd web && npm test -- nlp` agree, then `go test ./...`

## 3. Quick-add parse route

- [ ] 3.1 Add the optional `project_id` request field, section loading, `fields.section_id`/`project_id`, one section chip and `unmatched_sections` to `internal/httpapi/quickadd.go`; verify with new cases in `internal/httpapi/quickadd_test.go` covering the hint, unique section without a hint, encrypted names, path and lone-slash text, type error, auth and rate limit
- [ ] 3.2 Add the section chip words for the six server languages to `parseWordTable`; verify the route tests and `go test ./internal/httpapi -run QuickAdd`
- [ ] 3.3 Update `docs/api.md` and `docs/build-a-client.md` for the request field, fields, one chip, `unmatched_sections` and errors; verify `make docs-check`
- [ ] 3.4 Regenerate `docs/openapi.json` and the embedded gzip with `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`; verify `go test ./internal/httpapi` and `make docs-check`

## 4. Suggestions and chips

- [ ] 4.1 Add `/` to `tokenAtCaret`, `sectionSuggestions` and `sectionToken` in `web/src/lib/nlp/suggest.ts`: sections of the current or line project first, unique names when no project is known, project name as secondary text, no qualified queries and no Create section; verify with `web/src/lib/nlp/suggest.test.ts`
- [ ] 4.2 Add the section list, project-name secondary text and section icon to `web/src/app/TokenSuggest.tsx`, with no create entry; verify the suggestion list and no-create cases in `web/src/app/quickAdd.test.tsx`
- [ ] 4.3 Add the one section chip reading “Section · Project”, the section miss text and `data-miss-kind` to `web/src/app/ParseChips.tsx`, pass the section list through its callers, and add the section tint to `web/src/app/QuickAddTint.tsx`; verify chip, dismissal and tint cases in `web/src/app/parseChips.test.ts` and `web/src/app/quickAdd.test.tsx`
- [ ] 4.4 Add `useAllSections` to `web/src/lib/sections.ts`, update `web/src/app/QuickAdd.tsx` and its callers (`TaskListView`, `QuickAddSheet`, the command bar, `ReviewView`'s next-action dialog and `ShareCapture`) to pass the current project, and wire the title-field parse/suggestions; verify `web/src/app/quickAdd.test.tsx`, `web/src/app/quickAddSheet.test.tsx`, `web/src/app/titleField.test.tsx` and `npm run build`
- [ ] 4.5 Add every new interface string to all shipped message catalogs and the six server chip words; verify `make i18n-check`

## 5. Title editing and placement

- [ ] 5.1 Extend `EditPlan`/`editPlan` in `web/src/lib/nlp/edit.ts` with the section target and name; verify `web/src/lib/nlp/edit.test.ts`
- [ ] 5.2 Apply the section move in `web/src/app/titleEdit.ts` and `web/src/lib/undoActions.ts`: project + section + end-of-section position in one batch where possible, the existing cross-scope copy path otherwise; verify undo, placement and cross-scope cases in `web/src/app/titleEdit.test.ts` and `web/src/app/task-list/addPosition.test.tsx`
- [ ] 5.3 Add the recurring-task series carry and the subtask no-parse guard; verify a recurring task's open records move with the section and a subtask keeps `/Section` as text in `web/src/app/titleEdit.test.ts` and `web/src/app/titleField.test.tsx`
- [ ] 5.4 Pass the task's project and `allowSection` through `TitleField`, the task panel, inline editor, triage and phone task page; verify `web/src/app/titleField.test.tsx`, `web/src/app/task-list/inlineEditor.test.tsx` and `npm run build`
- [ ] 5.5 Update `docs/quick-add.md` and `docs/sections-and-boards.md`, including their `specs` front matter, for title editing, one chip and subtasks; verify `make docs-check`

## 6. Reusable lists and `o`

- [ ] 6.1 Keep `reuseMatchFor` as it is and apply a typed section to the reopened item; verify the reopened item moves and a section row without a token reuses as today in `web/src/lib/quickAddLinks.test.ts` and `web/src/app/quickAdd.reusable.test.tsx`
- [ ] 6.2 Make `SectionQuickAdd` pass the row's project to `QuickAdd`, preserve a typed section over the row's section and use it in the announcement; verify the list and board section-add cases in `web/src/app/task-list/addPosition.test.tsx` and `web/src/app/boardAddSection.test.tsx`
- [ ] 6.3 Make `afterListAdd` skip the `o` section override when the typed section differs, and disable sections when the `o` anchor is a subtask; verify the `o` cases in `web/src/app/task-list/addPosition.test.tsx`

## 7. Integration and release files

- [ ] 7.1 Confirm the `quick-add-section-token` row already added to `ROADMAP.md`'s **Next** table by the spec PR, move it to **Now** when implementation starts, and run `make docs`; verify `make docs-check`
- [ ] 7.2 Add `changelog.d/Added/quick-add-section-token.md` when the change is finished; verify `make repo-check`
- [ ] 7.3 Run `make web && make check && make bundle-budget`; verify every check passes
- [ ] 7.4 Run `make build && A11Y_ONLY=1 WIDTHS=360,1280 LANGS=en node scripts/ux-audit/tour.mjs` on the affected screens and `make screens`, then attach the before/after screenshots to the PR; verify the gate output and screenshots
- [ ] 7.5 Mark the ROADMAP row shipped, archive the change with `npx --yes @fission-ai/openspec@1.13.2 archive quick-add-section-token --yes`, run `make docs`, and verify `make openspec-validate` and `make docs-check`
