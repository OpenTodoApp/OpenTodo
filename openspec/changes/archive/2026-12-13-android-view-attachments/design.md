## Context

Every file the web app saves in the Android shell reaches `FileSaver.save` with its type: bytes made in the page through the bridge's `saveFile`, and a server file through the web view's download listener, whose type is the server's `Content-Type`. The server sends an attachment of an inline type with its real type, unless `download=1` asks for `application/octet-stream` (`ios-quick-look` made the web app ask without `download=1` in a shell).

## Decisions

- **D1. The type decides, as on iOS.** `image/*` except `image/svg+xml`, and `application/pdf`, are shown. Everything else, and `application/octet-stream`, gets the save dialog. The page hears `saved`, so the bridge contract does not change.
- **D2. Another app shows it, from a cache copy.** `ACTION_VIEW` with a `FileProvider` `content:` address and `FLAG_GRANT_READ_URI_PERMISSION`, so only the chosen viewer may read it, and only that one file. The copy sits in `cache/view/<random>/<name>`, so the viewer shows the real name. It is deleted when the app comes back to the front (`onStart` after the viewer), before the next file is shown, and at app start. Android may also clear the cache. Rejected: an in-app viewer (images need zoom and PDFs need `PdfRenderer` and paging, much more code for what the phone's viewer already does well), and opening the server address in a browser (no session).
- **D3. No viewer, the save dialog.** When no app handles the type, the copy goes back and the save dialog opens, as before.
- **D4. Download stays a save.** For a file held on the device the web app passes `application/octet-stream` when the user chose Download in a shell, as the server does for `download=1`. This also gives the iPhone app the save dialog for a held file, which `ios-quick-look` intended.

## Risks

- The viewer app (for example Google Photos) could keep its own copy. The common viewers do not for a `content:` address, and the user chooses the viewer.
