## 1. Tab bar

- [x] 1.1 The tab's name is as wide as its tab (`w-full truncate text-center`) and the tab has no side padding; verified at 100 % and 150 %, 360 and 390 px, light and dark, left to right and right to left, and minimised
- [x] 1.2 `scripts/ui-check/text-size.spec.ts`: the four names are shown, none is cut and each sits inside its tab within 1 px; fails before 1.1, passes after
- [x] 1.3 `npm test -- tabBar`, `npm run lint`, `npm run typecheck`, `make ui-lint`

## 2. Check

- [ ] 2.1 The `screens-shell--largest-text` baselines at 375 px from the UI baselines workflow; CI green
