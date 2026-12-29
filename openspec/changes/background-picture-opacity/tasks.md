## 1. Implementation

- [x] 1.1 The device-stored strength, clamped and written on the root (`web/src/lib/backgroundPicture.test.ts`, "the opacity of the veil")
- [x] 1.2 The veil reads the variable, and the first paint sets it (`web/src/index.css`, `web/public/appearance.js`)
- [x] 1.3 A Strength slider under the mode control, shown only under Veil (`web/src/app/AppearanceSection.tsx`)
- [x] 1.4 Search keywords and the locale catalogue (`npm run test -- src/lib/backgroundPicture` and `node scripts/i18n-check.mjs`)
- [x] 1.5 Docs, the decision record and a changelog fragment (`make docs-check`)

## 2. Verification

- [ ] 2.1 Before and after shots at 1280 and 390 px, light and dark, with `make preview` and `make shots` (attached to the pull request)
- [ ] 2.2 `make check` passes
- [ ] 2.3 Review by the maintainer
- [ ] 2.4 Archive the change once merged (`make docs` after)
