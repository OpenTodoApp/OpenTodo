## 1. Width

- [x] 1.1 `PLAN_PANEL_WIDTH` store (`opentodo.planPanel.width`, `--plan-panel-w`) and `:root[data-plan-split]` clamps in `index.css`
- [x] 1.2 `PlanPanel` docked: `PanelResizeHandle` named "Resize the planning list" on its edge; the width is applied while it is open (vitest `src/app/calendarPlanPanel.test.tsx` "the planning list has its own resize handle")

## 2. Check

- [x] 2.1 Drag and reload in Chromium at 1280 px (light, dark), `npm run build`, `make openspec-validate`, i18n-check
