## 1. Save bar

- [x] 1.1 `web/src/ui/patterns/SaveBar.tsx`: when the bar appears or grows, `clearFocusOfBars` (lib/focusClearance) scrolls the focused field clear; `web/src/ui/patterns/saveBar.test.tsx` "never covers the focused field (#2253)" covers appearing, growing, and focus beside the column or in a sheet; verified by `npx vitest run src/ui/patterns/saveBar.test.tsx` and in a 700×500 window in Chromium, renaming a workspace with its Name field near the bottom of the page
- [x] 1.2 Changelog fragment; `make openspec-validate`, `npm run typecheck`, `npm run lint`
