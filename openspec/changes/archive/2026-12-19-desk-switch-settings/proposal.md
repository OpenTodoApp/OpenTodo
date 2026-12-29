## Why

Desk (service desks and request forms, `desk-forms`) is off until the server owner turns on the owner switch `desks.enabled`, but today the only way to do it is `PUT /api/v1/settings/desks`. An owner who opens a project's "Desk…" and reads "The server owner hasn't turned on service desks" has nowhere in the app to turn it on (pixari, 2026-12-19).

## What Changes

- Settings → Features → All features gains a **Desk** row, last in the Work group, for the server owner only: the Desk icon, its one line ending in Learn more (the Service desk guide, screen `features/desk`), the "This server" badge and a switch that reads and writes `desks.enabled` through the existing route.
- The switch is disabled while it loads, offline and on the demo (where the server keeps desks off).
- The Service desk guide says to turn Desk on there instead of through the API.

Out of scope: what a desk does, the switch's server rules, showing the row to people who can't change it (the project's "Desk…" already says why it is unavailable). ROADMAP: completes the owner side of `desk-forms` (#2497).

No new op field, no new route, no new environment variable.

## Capabilities

### Modified Capabilities

- `settings-navigation`: "Features page".

## Impact

- Web: `app/FeaturesSettings.tsx`, `app/settingsPages.tsx`, `lib/api.ts`, `lib/settingsCopy.ts`, `app/settingsIndex.ts`, the strings in every locale, tests.
- Docs: `docs/service-desk.md` (`screens: [features/desk]`, how to turn it on).
