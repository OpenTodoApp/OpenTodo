# Tasks

## 1. Proposal

- [x] 1.1 Draw the alternatives in `web/src/proposals/quick-add-reminder.stories.tsx`. Verify: `npx vitest run src/proposals` passes in `web/`.
- [x] 1.2 `make proposal-shots NAME=quick-add-reminder`; the maintainer chooses an alternative (A, 2026-12-18), recorded in `docs/design-decisions.md`. Verify: the choice is in the pull request and `make docs-check` passes.

## 2. Web

- [x] 2.1 The chosen control on the phone's sheet (`SheetBar`) and a list's line (`LineTools`), writing reminder words (D2). Verify: tests that a pick writes `remind me 1 hour before` and the reminder chip appears; shots at 1280 and 390 px, light and dark.

## 3. Native

- [x] 3.1 The `reminder` tool in the engine's quick-add view (D3), and the bell glyph for the tool and the `reminder` chip on Android and iOS. Verify: `quickAddView` tests; the native shells build in CI.
