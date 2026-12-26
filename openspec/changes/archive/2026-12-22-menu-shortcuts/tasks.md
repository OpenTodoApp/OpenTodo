# Tasks

## 1. Shared keyboard behavior

- [x] 1.1 Move the single-key preference into shared client logic and use generic shortcut matching in the menu keyboard model, including alternatives, sequences, layout, disabled items, focus, preferences and composition. Verify `src/ui/Menu.test.tsx` and `src/app/shortcuts/dispatch.test.ts`.
- [x] 1.2 Use the shared behavior for ActionMenu and plain Menu items; remove the habit-only shortcut activation mechanism, correct mismatched local menu key labels and exercise actions, pickers and confirmations through the keyboard. Verify `src/ui/ActionMenu.test.tsx`, the habit menu tests, and the user/menu tests.

## 2. Documentation and integration

- [x] 2.1 Describe menu shortcut precedence in the keyboard guide, record the design decision and roadmap row, and use a single changelog fragment. Verify `make docs` and `make docs-check`.
- [x] 2.2 Verify the web test suite, build, app-wide menu behavior in Chromium, and run `make check` and `make openspec-validate`.

The final `make check` run passed, including the Go suite, 13,643 web tests, 28 performance tests and strict validation of all 266 OpenSpec items. The build and bundle budget passed. Chromium verified a touch-opened sheet, the habit's tiny check-in, Rename, moving a label, restoring a deleted item, the permanent-delete confirmation and the account menu's Help sequence.
