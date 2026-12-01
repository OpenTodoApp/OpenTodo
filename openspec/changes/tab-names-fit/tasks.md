## 1. Tab bar

- [x] 1.1 The tab's name takes its tab's width, wraps at a space to two lines (`line-clamp-2`, `break-keep`, `text-balance`) and ends a word that does not fit in an ellipsis; the tab has no side padding; the bar's height is unchanged; verified at 100 % and 150 %, 360 and 390 px, light and dark, left to right and right to left, minimised, and in all 13 languages
- [x] 1.2 `scripts/ui-check/text-size.spec.ts`: the four names are shown, each sits inside its tab, one that does not fit is clipped, and at 100 % every English name is whole; fails before 1.1, passes after
- [x] 1.3 `npm test -- tabBar`, `npm run lint`, `npm run typecheck`, `make ui-lint`

## 2. Check

- [ ] 2.1 The `screens-shell--largest-text` baselines at 375 px from the UI baselines workflow; CI green
