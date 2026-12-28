# Tasks

## 1. Web app

- [x] 1.1 The pictures in `web/public/backgrounds/` (WebP, picture and tile) and `web/src/lib/backgroundPresets.ts`. Verify: `npx vitest run src/lib/backgroundPresets.test.ts`.
- [x] 1.2 `chooseBackgroundPreset` and the preset key (D1, D2). Verify: `npx vitest run src/lib/backgroundPresets.test.ts src/lib/backgroundPicture.test.ts`.
- [x] 1.3 `BackgroundGallery` in Appearance and in a workspace's look (D3). Verify: `npx vitest run src/app/backgroundPictureRow.test.tsx src/app/workspaceLook.test.tsx`.
- [x] 1.4 Look at Settings → Appearance and Today with a preset at 1280 and 390 px, light and dark.

## 2. Release

- [x] 2.1 Strings in every catalog, `docs/themes.md`, a row in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/background-presets.md`.
- [x] 2.2 Delete `web/src/proposals/background-presets.stories.tsx` and archive the change.
