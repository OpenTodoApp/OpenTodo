## 1. Contract and web

- [x] 1.1 `row-details` in `ShellCapability`; `ShellRowView.detailed`, `notes`, `facts` up to 12; `make bridge-contract`
- [x] 1.2 `rowView` adds start, estimate, energy, assignee and origin under Show on rows, and in Detailed every fact and the notes preview, only with `row-details` (vitest `src/app/surfaces/listParts.test.ts`)
- [x] 1.3 Fixture `list-detailed.json` (`src/lib/shellBridge.fixture.test.ts`)

## 2. Shells

- [x] 2.1 Android and iOS list `row-details` with the native screens and draw a Detailed row: the notes under the title, every fact four to a line (`TaskRowTest`, `ListModelTest`, `BridgeFixtureTest`, `TaskRowTests`, `FrameTests`)

## 3. Docs and checks

- [x] 3.1 ROADMAP row, changelog fragment `changelog.d/Fixed/native-row-details.md`, `make docs`
- [x] 3.2 Web tests, typecheck and lint, `make openspec-validate`, Android and iOS unit tests in CI
- [ ] 3.3 Device check through TestFlight: a Detailed project with notes, estimate and assignee; One line; Show on rows hiding a property Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
