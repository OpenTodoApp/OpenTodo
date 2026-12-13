## 1. Preference

- [x] 1.1 `TaskOpenPref` gains `dialog`; `readTaskOpen` keeps unknown values as `page`; Settings → Appearance → Task details offers **In a dialog**. Verify: `npx vitest run src/app/taskDialog.test.tsx` (reads `dialog`, writes it as an op).

## 2. The dialog

- [x] 2.1 `panel.ts` opens a task in the dialog from 1024 px when chosen and nothing docks; `PanelHost` renders `TaskDetail` (`variant="dialog"`) in the lazy `TaskDialog` frame. Verify: `taskDialog.test.tsx` (opens over the list, Escape and a click outside close it, below 1024 px the page opens), `sidePanel.test.tsx` unchanged.
- [x] 2.2 Docs: `docs/task-panel.md`, `docs/settings-you.md`, `docs/interface-guide.md`; changelog fragment. Verify: `make docs && make docs-check`.
