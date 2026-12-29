# Tasks

## 1. Design

- [x] 1.1 Draw two or three variants for phone and computer in the workbench (`Proposals/hide-empty-sections`), with shots light and dark (`make proposal-shots NAME=hide-empty-sections`)
- [x] 1.2 Ask pixari to choose in Factory and write the chosen one into design.md (A · One line at the end, OT-1488)

## 2. Build

- [x] 2.1 Declare `empty_sections` on `project_prefs` in `internal/sync/ops.go` and regenerate the schema; verify with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` and `go test ./internal/sync`
- [x] 2.2 Display options: Empty sections (Show, Hide) on a project's List grouped by Section, reusable lists included, never the board; verify with `src/lib/listDisplay.test.ts` and `src/app/hideEmptySections.test.tsx` (stored as `hidden` on the personal prefs)
- [x] 2.3 List: hide empty sections, the line that says how many and shows them, show them while dragging, keep a section added in the list, the native list's folded line; verify with `src/lib/listGroups.test.ts` and `src/app/hideEmptySections.test.tsx`
- [x] 2.4 Tests for every scenario; verify with `npm test` in web/
- [x] 2.5 Guides (reusable-list-aisles "Hide empty aisles", a link from sections-and-boards), changelog fragment, text in every shipped language; verify with `make docs-check` and `make i18n-check`
- [ ] 2.6 Shots at 1280 and 390 px, light and dark, before and after, in the pull request
- [ ] 2.7 @person Try it on your grocery list on the phone.
  - Open a reusable list with aisles where several are empty.
  - Open Display options and choose Empty sections → Hide.
  - Add an item to an empty aisle, then show the empty aisles with the line at the end and move an item into one.
  - Expect: empty aisles are gone with one line that says how many, an aisle comes back as soon as something is in it, and Show brings every aisle back in its place.
