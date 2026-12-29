## 1. Server

- [x] 1.1 Manifest template and `GET /outlook/manifest.xml` (signed in, origin-derived id, https only); route policy and route-matrix entry (`go test ./internal/httpapi -run 'Outlook|RouteMatrix'`)
- [x] 1.2 Public static `/outlook/command.html`, `/outlook/done.html`, icons, with their own CSP (Outlook frame-ancestors, Microsoft CDN script) and every other page unchanged (`go test ./internal/httpapi -run 'Outlook|CSP'`)
- [x] 1.3 Validate the manifest with Microsoft's `office-addin-manifest validate` in a scratch folder (not a dependency): valid for Outlook on the web, Windows, Mac, iOS and Android

## 2. Web

- [x] 2.1 `share.ts` recognises Outlook message links as an `email` origin (vitest `src/lib/share.test.ts`)
- [x] 2.2 `/share?via=outlook` goes to `/outlook/done.html` after Save or Cancel (vitest `src/app/shareCaptureOrigin.test.tsx`)
- [ ] 2.3 Settings → Capture → Bookmarklet and extension row with the download and How to install, strings in every catalog (`node scripts/i18n-check.mjs`), shots at 1280 and 390 px light and dark

## 3. Docs

- [x] 3.1 `docs/outlook.md`, a row in `docs/capture.md`, `docs/api.md`, SECURITY.md (public add-in pages, CSP), changelog fragment `changelog.d/Added/outlook-add-in.md`, `make docs` and `make docs-check`

## 4. Check

- [ ] 4.1 `make check`, `make openspec-validate`
- [ ] 4.2 Tried by the maintainer in Outlook on the web and desktop with a real mailbox (not possible from CI)

## 5. The email text (D6)

- [x] 5.1 Command reads the plain text and hands it over through `open.html` (messageChild), public page and service-worker bypass
- [x] 5.2 Capture screen switch **Add the email text**, off by default, remembered per device; tests and translations
- [x] 5.3 Guide, API docs, security note, changelog
