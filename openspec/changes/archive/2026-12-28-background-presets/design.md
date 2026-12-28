# Design

## D1. A preset is a picture of one's own that the app hands over

Choosing a preset fetches `/backgrounds/<id>.webp` from the person's own server (same origin, the CSP's `connect-src 'self'`) and passes the bytes through the redraw a chosen file goes through (background-picture D4): decoded, redrawn as a JPEG of at most 1600 px and kept in device storage. So `public/appearance.js`, the stylesheet, a workspace's own picture (workspace-look D3) and the rule that only a `data:image/jpeg` value is drawn need no change, and a preset keeps working offline once chosen. Pointing the stylesheet at the file instead would be lighter on storage but would make the first paint depend on the network and on the service worker, and give the app two kinds of picture.

Failing to fetch (offline, an older server) says so in the row and keeps the picture as it was.

## D2. Which preset is kept

`opentodo.backgroundPicturePreset` (and `.ws.<id>` for a workspace) names the preset the kept picture came from, so its tile is marked. It is written with the picture and cleared when the person chooses a file of their own or removes the picture; an unknown value reads as none. It is device storage, like the picture.

## D3. The tiles

The coordinator chose A for the maintainer (2026-12-28) from two drawings in the workbench (`Proposals/background-presets`, deleted on archiving; shots kept with the pull request):

- **A: Pictures in the row** (built): the row's title, with Off/Veil/Header and Remove picture beside it once a picture is kept, then a grid of tiles (6 across from 640 px, 4 on a phone): your own picture first (an upload sign, or the picture once it is yours), then the sixteen. One tap keeps a picture; the first one turns Header on, as today.
- **B: Pictures in a dialog**: the row keeps a small preview and Change picture, which opens the pictures with their names and "From this device".

A puts the choice where the effect is seen, in one tap, and fits the settings redesign's "see while you choose". Tiles are buttons with `aria-pressed` and the picture's name as their label and tooltip; the tile images load lazily.

## D4. Size

The sources (2.9 MB of JPEG) are re-encoded as WebP at quality 78: 16 pictures of 15 to 66 KB and 16 tiles under 4 KB, about 490 KB in all. WebP and JPEG are outside the service worker's precache globs, so no device downloads them until it shows Appearance (the tiles) or picks one (the picture). A test keeps their sizes and dimensions.
