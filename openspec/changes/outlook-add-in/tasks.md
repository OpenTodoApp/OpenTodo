## 1. Server

- [ ] 1.1 Manifest template and `GET /outlook/manifest.xml` (signed in, origin-derived id, https only); route policy and route-matrix entry (`go test ./internal/httpapi -run 'Outlook|RouteMatrix'`)
- [ ] 1.2 Public static `/outlook/command.html`, `/outlook/done.html`, icons, with their own CSP (Outlook frame-ancestors, Microsoft CDN script) and every other page unchanged (`go test ./internal/httpapi -run 'Outlook|CSP'`)
- [ ] 1.3 Validate the manifest with Microsoft's `office-addin-manifest validate` in a scratch folder (not a dependency)

## 2. Web

- [ ] 2.1 `share.ts` recognises Outlook message links as an `email` origin (vitest `src/lib/share.test.ts`)
- [ ] 2.2 `/share?via=outlook` goes to `/outlook/done.html` after Save or Cancel (vitest)
- [ ] 2.3 Settings → Integrations row with the download and the steps, strings in every catalog (`node scripts/i18n-check.mjs`), shots at 1280 and 390 px light and dark

## 3. Docs

- [ ] 3.1 `docs/capture.md` "Outlook add-in", SECURITY.md (public add-in pages, CSP), changelog fragment `changelog.d/Added/outlook-add-in.md`, ROADMAP row, `make docs`

## 4. Check

- [ ] 4.1 `make check`, `make openspec-validate`
- [ ] 4.2 Tried by the maintainer in Outlook on the web and desktop with a real mailbox (not possible from CI)
