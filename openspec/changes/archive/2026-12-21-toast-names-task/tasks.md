## 1. Build

- [x] 1.1 `completeUndoable` names the step after the task (`tickLabel` in `web/src/lib/undoActions.ts`), the title cut with the shared `clip`; verify with `npx vitest run src/lib/undoActions.test.ts`
- [x] 1.2 Two messages in every catalog, `messages.json` extracted; verify with `node scripts/i18n-check.mjs`
- [x] 1.3 The toast and its live region show the name; verify with `npx vitest run src/app/undo.test.tsx src/app/undoCoverage.test.tsx src/app/moreFeatures.test.tsx src/app/review/closeDay.test.tsx`
- [x] 1.4 Changelog fragment, before/after shots at 1440 and 390 px; `npm test` in web/
