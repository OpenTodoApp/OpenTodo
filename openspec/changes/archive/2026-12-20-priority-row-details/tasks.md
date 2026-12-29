# Tasks

## 1. Display preference

- [x] 1.1 Add the default-on list switch and reuse hidden-property storage and Reset. Verify the panel and persistence in `web/src/app/listDisplayPanel.test.tsx` and `web/src/lib/listDisplay.test.ts`, including scope, view layout changes, and independence from other lists.
- [x] 1.2 Accept the property in the saved-view API. Extend the accepted-value case in `internal/httpapi/views_test.go`, keep the unknown-value rejection cases, and run `go test ./...` after building the web app.

## 2. Row display and accessibility

- [x] 2.1 Render the preference in One line and Detailed. Extend `web/src/app/rowLayouts.test.tsx` for the default and hidden presentations, a custom priority name announced once, a Detailed row with no other facts, and the unchanged circle style. Verify by running `npm test` and `npm run build` in `web/`.
- [x] 2.2 Document the switch in `docs/row-layouts.md` and verify the generated help with `make docs` and `make docs-check`.

## 3. Integration checks

- [x] 3.1 Verify the live list updates and reset in a local demo. Capture before/after screenshots with `make preview` and `make shots` at 1280 and 390 px in light and dark, showing both row layouts and the switch where offered.
- [x] 3.2 Run `make check`, `make ui-check`, `make bundle-budget`, and `make openspec-validate` before proposing the PR.

## Workflow follow-up

- Archive the validated OpenSpec change and add the roadmap and changelog entries when preparing the PR. Regenerate and verify the docs.
