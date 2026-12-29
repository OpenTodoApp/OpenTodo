# Tasks

## 1. Colours of the device

- [x] 1.1 `web/src/lib/deviceColours.ts`: the stored value, the overlay and the one writer; the setters of mode, accent, custom accent and themes use it. Verified: `web/src/lib/deviceColours.test.ts`.
- [x] 1.2 The provider applies the overlay after the workspace's look. Verified: `web/src/app/deviceColours.test.tsx`.
- [x] 1.3 Settings → Appearance: the **Own colours** switch, first in Colours, with translations. Verified: `web/src/app/deviceColours.test.tsx`, `make i18n-check`, shots at 1280 and 390 px in light and dark.

## 2. Release

- [x] 2.1 Changelog fragment `changelog.d/Added/own-colours-per-device.md`; `docs/settings-you.md` and `docs/themes.md`. Verified: `make docs-check`.
