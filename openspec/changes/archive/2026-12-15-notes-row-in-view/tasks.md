## 1. Row in view

- [x] 1.1 `rowTop`: under a sticky page header, under the phone's header, minus the scroller's top padding without one (vitest `src/app/notesRowTop.test.ts`)
- [x] 1.2 The row and the corner stick in the docked note at 1280 px and on the phone page at 390 px, light and dark (`make preview`, screenshots in the pull request)
- [x] 1.3 A wrapped line in a list item starts at the text's edge (390 px screenshot)

## 2. Check

- [x] 2.1 `npm test` and `npm run build` in web/, `make bundle-budget`, `make openspec-validate`, `make docs-check`
