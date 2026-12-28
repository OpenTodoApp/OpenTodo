# Proposal

## Why

A background picture needs a picture first, and most people do not have one at hand that suits an app they open every day. The maintainer made sixteen pictures for OpenTodo (landscapes and quiet textures, 1600 × 900) so anyone can pick one in a tap; uploading one's own stays.

## What Changes

- Settings → Appearance → **Background picture** shows the pictures as tiles: first a tile for **your own picture** (choosing a file, as today), then the sixteen that come with OpenTodo. The kept one is marked. Off, Veil and Header and **Remove picture** appear beside the row's title once a picture is kept. Nothing changes until the person picks: the mode stays Off by default.
- A workspace's own look (Settings → Workspaces → General) offers the same tiles.
- The pictures are WebP files in the web app (about 50 KB each, 320 × 180 tiles of about 3 KB), served by the person's own server, never precached. Choosing one fetches it from that server and redraws it on the device exactly like a picture of one's own, so the rest of the app, the first paint and the device-only rule are unchanged.

## Capabilities

### Modified Capabilities

- `appearance-preferences`: "Background picture per device" also offers the pictures that come with OpenTodo.

## Impact

- `web/public/backgrounds/` (32 files, about 490 KB in the binary), `web/src/lib/backgroundPresets.ts`, `backgroundPictureFile.ts` (`chooseBackgroundPreset`, `backgroundPreset`), `backgroundPicture.ts` (the preset key), `web/src/app/BackgroundGallery.tsx`, `AppearanceSection.tsx`, `WorkspaceLook.tsx`, locales, `docs/`.
- No op, route, schema change or dependency. Nothing is requested from a third party.
