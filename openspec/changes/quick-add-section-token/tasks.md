# Tasks

## 1. Web parser

- [ ] 1.1 Add `SectionRef`, `matchSection` and `sectionMiss` to `web/src/lib/nlp/attributes.ts`, with folded exact/unique-prefix matching, scope and duplicate tie-break; verify with new unit tests in `web/src/lib/nlp/attributes.test.ts` and `cd web && npm test -- nlp`
- [ ] 1.2 Extend `ParseContext` with `sections` and `projectId`, `ParseResult` with `sectionId`, and `parse()` with deferred bare-section resolution, project scoping, first-placement rules, implicit project chip, section chip and path-noise guard; verify with `web/src/lib/nlp/nlp.test.ts` and the exact-result fixtures
- [ ] 1.3 Add `section_id` and the non-persisted `sectionTyped` marker to `QuickAddInput`/`toTaskInput` and `pastedInputs`; verify a parsed section produces both ids and the marker in `web/src/lib/nlp/quickadd.test.ts`
- [ ] 1.4 Add section cases to `web/src/lib/nlp/quickadd.vectors.json` and update `web/src/lib/nlp/vectors.test.ts` to compare `sectionId`; verify `cd web && npm test -- nlp` passes
- [ ] 1.5 Export the new types from `web/src/lib/nlp/index.ts`; verify `cd web && npm run build` type-checks

## 2. Go parser

- [ ] 2.1 Add `Section` and `ProjectID` to `internal/quickadd.Context`, `SectionID` to `Result`, and section matching/deferred resolution to `internal/quickadd/attributes.go` and `parse.go`; verify against the shared vectors with `go test ./internal/quickadd`
- [ ] 2.2 Add the `section` and implicit `project` marks and update `internal/quickadd/vectors_test.go`; verify `go test ./internal/quickadd`
- [ ] 2.3 Run the shared vectors through both parsers with the new cases; verify `go test ./internal/quickadd` and `cd web && npm test -- nlp` agree, then `go test ./...`

## 3. Quick-add parse route

- [ ] 3.1 Add the optional `project_id` request field, section loading, `fields.section_id`/`project_id`, section and implicit project chips, and `unmatched_sections` to `internal/httpapi/quickadd.go`; verify with new cases in `internal/httpapi/quickadd_test.go` covering the hint, qualified form, encrypted names, path guard, type error, auth and rate limit
- [ ] 3.2 Add the section chip words for the six server languages to `parseWordTable`; verify the route tests and `go test ./internal/httpapi -run QuickAdd`
- [ ] 3.3 Update `docs/api.md` and `docs/build-a-client.md` for the request field, fields, dual chips, `unmatched_sections` and errors; verify `make docs-check`
- [ ] 3.4 Regenerate `docs/openapi.json` and the embedded gzip with `UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`; verify `go test ./internal/httpapi` and `make docs-check`

## 4. CLI

- [ ] 4.1 Load sections for `ot add --natural` when the line contains `/` or `--project` is given, pass the project hint and write `section_id`/`project_id`; verify with `go test ./internal/cli -run AddNatural`
- [ ] 4.2 Refuse a section outside the `--project` project and `--project none` with a section token as usage errors; verify the new CLI error tests
- [ ] 4.3 Update the `--natural` row and notes in `docs/cli.md`; verify `make docs-check`
- [ ] 4.4 Verify the full CLI package with `go test ./internal/cli` and `go test ./...`

## 5. Routines

- [ ] 5.1 Pass the step's project as the quick-add hint and set `section_id`/`project_id` in `internal/rules/routine_more.go`; verify with a Create-tasks routine test in `internal/rules`
- [ ] 5.2 Verify `go test ./internal/rules` and `go test ./...`

## 6. Suggestions, chips and tint

- [ ] 6.1 Add `/` to `tokenAtCaret`, `sectionSuggestions` (including qualified `/Work/Bac` queries), `sectionToken` and `hasExact` in `web/src/lib/nlp/suggest.ts`; verify with `web/src/lib/nlp/suggest.test.ts`
- [ ] 6.2 Add the section list, project paths, section icon and the create-section action to `web/src/app/TokenSuggest.tsx`; verify the suggestion list, create conditions and no-create-in-Inbox cases in `web/src/app` tests
- [ ] 6.3 Add the section chip, implicit project chip, section miss text and `data-miss-kind` to `web/src/app/ParseChips.tsx`, and the section tint precedence to `web/src/app/QuickAddTint.tsx`; verify chip, dismissal and tint tests
- [ ] 6.4 Add the section field kind, `/` token, icon, name and value to `web/src/app/quickadd/fields.ts` and `FieldRows.tsx`; verify the palette row and set/unset cases
- [ ] 6.5 Update `web/src/app/QuickAdd.tsx` and the title-field parse/suggestion wiring for sections and the current project; verify `cd web && npm test` and `npm run build`

## 7. List and phone controls

- [ ] 7.1 Add the Section button to `web/src/app/quickadd/LineTools.tsx` and the Section tool to `SheetBar.tsx`; verify starting `/`, selecting a set token and the keyboard/aria cases in `quickAddLineTools.test.tsx` and the sheet tests
- [ ] 7.2 Add stories for section suggestions, dual chips, the list Section button and the phone Section tool in `web/src/app/quickAdd.stories.tsx`; verify `make ui-check`
- [ ] 7.3 Regenerate intentional UI baselines and affected docs screenshots after checking 320/360/640 px wrapping; verify `make ui-check` and `make docs-check`
- [ ] 7.4 Update `docs/quick-add.md` for the `/` token, scope, suggestions, create rules, dual chips, buttons and path quoting; verify `make docs-check`

## 8. Title editing and placement

- [ ] 8.1 Extend `EditPlan`/`editPlan` in `web/src/lib/nlp/edit.ts` with the section target and name; verify `web/src/lib/nlp/edit.test.ts`
- [ ] 8.2 Apply the section move in `web/src/app/titleEdit.ts` and `web/src/lib/undoActions.ts`: project + section + end-of-section position in one batch where possible, the existing cross-scope copy path otherwise; verify undo, placement and cross-scope tests
- [ ] 8.3 Add the recurring-task series carry and the subtask no-parse guard; verify a recurring task's open records move with the section and a subtask keeps `/Section` as text
- [ ] 8.4 Pass the task's project and `allowSection` through `TitleField`, the task panel, inline editor, triage and phone task page; verify `cd web && npm test` and `npm run build`
- [ ] 8.5 Update `docs/quick-add.md` and `docs/sections-and-boards.md` for title editing and subtasks; verify `make docs-check`

## 9. Reusable lists and `o`

- [ ] 9.1 Make `reuseMatchFor` ignore the row default but skip a typed section; verify a typed section creates a new task and a section row without a token reuses
- [ ] 9.2 Make `SectionQuickAdd` preserve a typed section over the row's section and use it in the announcement; verify the list and board section-add tests
- [ ] 9.3 Make `afterListAdd` skip the `o` section override when the typed section differs, and disable sections when the `o` anchor is a subtask; verify the `o` tests

## 10. Integration and release files

- [ ] 10.1 Add the **Next** row for `quick-add-section-token` (issue #2157) to `ROADMAP.md` and run `make docs`; verify `make docs-check`
- [ ] 10.2 Add `changelog.d/Added/quick-add-section-token.md` when the change is finished; verify `make repo-check`
- [ ] 10.3 Run `make web && make check && make bundle-budget`; verify every check passes
- [ ] 10.4 Run the accessibility gate on the affected screens and attach before/after screenshots to the PR; verify the gate output and screenshots
- [ ] 10.5 Archive the change with `npx --yes @fission-ai/openspec@1.13.2 archive quick-add-section-token --yes` and verify `make openspec-validate`
