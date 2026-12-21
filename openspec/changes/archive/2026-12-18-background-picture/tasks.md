# Tasks

## 1. Web app

- [x] 1.1 `web/src/lib/backgroundPicture.ts`: mode and picture in device storage, redrawing, `applyBackgroundPicture`; `public/appearance.js` draws it before the first paint. Verify: `npx vitest run src/lib/backgroundPicture.test.ts`.
- [x] 1.2 The Background picture row in Settings → Appearance. Verify: `npx vitest run src/app/backgroundPictureRow.test.tsx`.
- [x] 1.3 Veil and Header in `index.css`, `data-app-shell` on the shell, `data-day-head` on the phone's day head; look at Today and Upcoming at 1280 and 390 px, light and dark (`BG_PICTURE=veil:<file> make shots`).

## 2. Release

- [x] 2.1 Strings in every catalog, `docs/themes.md`, a row in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/background-picture.md`.
