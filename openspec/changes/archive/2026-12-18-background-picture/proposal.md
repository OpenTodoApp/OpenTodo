# Proposal

## Why

People asked for a picture of their own in the app, as other to-do apps offer, to make it more pleasant to open every day (contributor PR #3193). OpenTodo keeps settings few and text readable, so the picture has to come without knobs and without touching contrast.

## What Changes

- Settings → Appearance gets one row, **Background picture**: choose a picture file, change it or remove it, and once there is one pick **Off**, **Veil** or **Header**. Off by default.
- **Veil**: the picture, blurred, behind the whole app under a fixed veil of the theme's own colours.
- **Header**: the picture behind the title of a day page (Today, Upcoming), under a dark scrim, with the head's text in white. Every other page is unchanged.
- The picture is redrawn on the device (longest side 1600 px, JPEG) and kept in device storage: it is never synced, uploaded, exported or requested from anywhere. Its strength is fixed: there is no opacity setting.

## Capabilities

### Modified Capabilities

- `appearance-preferences`: adds "Background picture per device".

## Impact

- `web/src/lib/backgroundPicture.ts` (device storage, redrawing, the root attribute), `public/appearance.js` (the first paint), the row in `AppearanceSection`, `settingsCopy`, `index.css`, `Shell` (`data-app-shell`), `PhonePageHeader` (`data-day-head`), `scripts/shot.mjs` (`BG_PICTURE=`), locales, `docs/themes.md`, `docs/design-decisions.md`.
- No op, route, schema change or dependency.
