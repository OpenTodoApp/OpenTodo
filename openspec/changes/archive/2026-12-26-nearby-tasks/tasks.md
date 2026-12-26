## 1. Logic

- [x] 1.1 `web/src/lib/nearby.ts`: distance, groups, radius, position (verify: `npx vitest run src/lib/nearby.test.ts`)

## 2. Screen

- [x] 2.1 `NearbyView` at `/nearby`, More group, palette, tab bar place (verify: `npx vitest run src/app/locations/nearbyView.test.tsx src/app/sidebar.test.tsx`)
- [x] 2.2 Texts in every shipped language (verify: `make i18n-check`)
- [x] 2.3 Story and shots at 390 px and tablet, light and dark (verify: `make ui-check`)

## 3. Docs and checks

- [x] 3.1 Locations guide and changelog fragment (verify: `make docs-check`)
- [x] 3.2 `npm test`, `npm run build`, `make check` (verify: CI green)
