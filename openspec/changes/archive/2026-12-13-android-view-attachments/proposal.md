## Why

In the Android app, tapping an image or PDF attachment opens the save dialog, so every file you only want to look at is stored on the phone, sensitive scans included (#2430). The iPhone app shows them in Quick Look (`ios-quick-look`).

## What Changes

- In the Android shell, a file the web app saves whose type is an image (not SVG) or a PDF opens in the phone's viewer (`ACTION_VIEW`) instead of the save dialog. The viewer gets a read-only `content:` address of a copy in the app's cache, through a `FileProvider` limited to that folder. The copy goes when the app is in front again, at the next file shown, and at app start.
- No app on the phone views the type: the save dialog opens as before.
- **Download** still saves: the server already sends `download=1` as `application/octet-stream`, and the web app now hands a file it holds on the device (a decrypted or not yet uploaded attachment) to a shell as `application/octet-stream` when the user chose Download, so iOS and Android both offer the save dialog for it.

Out of scope: an in-app viewer for every platform (#2016), and the installed web app in an Android browser, where the browser decides.

Roadmap: none; a small addition to `native-shells`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-shells`: images and PDFs open in the phone's viewer in the Android app.

## Impact

- Android: `FileSave.views`, `FileSaver` (view, clean-up), `MainActivity.onStart`, a `FileProvider` in the manifest with `res/xml/file_paths.xml` (androidx.core, already present). No new permission or dependency.
- Web: `lib/attachmentOpen.ts` (Download of a held file in a shell).
- No server, bridge or op change.
