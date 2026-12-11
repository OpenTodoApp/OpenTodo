# Tasks

## 1. Breadcrumb

- [x] 1.1 The crumb's "Settings" link navigates to `{ view: 'settings' }` (design D1). Verify: a test in `web/src/app/settingsSections.test.tsx` "the breadcrumb's Settings opens the Settings home".

## 2. Transitions

- [x] 2.1 `showRouteChange` changes at once between two Settings routes while `SETTINGS_TWO_COLUMN_QUERY` matches (D2). Verify: tests in `web/src/app/pageTransition.test.ts`: wide Settings → section → page has no direction; entering and leaving Settings still slide; below 1024 px Settings levels slide.
- [x] 2.2 Look at it: `make preview`, Settings at 1280 and 390 px, light and dark, before and after.
