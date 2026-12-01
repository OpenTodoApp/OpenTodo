## 1. Gesture

- [x] 1.1 `edgeSwipe.ts`: `watchEdgeSwipe` reads touch events and holds the touch from the first sideways move; a second finger, a `touchcancel` or a move a drag holds ends it (`npx vitest run src/app/edgeSwipe.test.ts`, "a back-arrow page on an iPhone (issue 2280)")
- [x] 1.2 The layout check's swipe back sends real touch input through the browser (`scripts/e2e-layout.mjs` `swipeBack`)

## 2. Check

- [x] 2.1 Chromium touch emulation (390 × 844, real touch input): before, `pointercancel` after 24 px and the page springs back; after, the drag goes back, sideways and diagonally, and a steep diagonal is left to the scroll
- [x] 2.2 `npx vitest run src/app`, `npm run typecheck`, `npx eslint` on the touched files, `make openspec-validate`, `make docs-check`
