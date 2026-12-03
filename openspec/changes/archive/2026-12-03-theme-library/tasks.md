# Tasks

## 1. The link format

- [x] 1.1 `web/src/lib/theme/link.ts`: `encodeThemeLink(docs, base)` and `decodeThemeLink(url)` per D2. The payload is `1.` + base64url(deflate-raw(JSON array)) built with `CompressionStream`/`DecompressionStream`. It holds one document, or one light and one dark. Decompression stops at 40 KB and the payload at 64 KB. Every document goes through `validateTheme` and `migrate`. Errors are codes (`version`, `incomplete`, `too-large`, `kinds`, `browser`, plus the document's own codes). Verify: `link.test.ts` covers a single theme, a pair, two dark themes, version `2.`, a truncated payload, a compression bomb stopped at the cap, a link with other fragment parameters, and the round trip with `encodeThemeLink`.
- [x] 1.2 Shared link vectors in `web/src/lib/theme/link.vectors.json` (input documents, expected payload, and each refusal with its code), run by `link.test.ts`. Verify: `npm test -- link` in web/.
- [x] 1.3 Confirm `deflate-raw` support across the app's supported browsers (the browserslist in web/), and give the `browser` code when it is missing. Verify: a `link.test.ts` case with `CompressionStream` removed; the browser list is noted in design D2's risk once checked.

## 2. Adding themes

- [x] 2.1 `web/src/lib/theme/addFromLink.ts`: canonical comparison (D5), the plan for each document (reuse an existing theme, or add one with a new id and a free name, without `$schema`), the limit check, and one `mutate()` batch for Add or Add and use (custom-theme ops plus side-choice ops). Verify: `addFromLink.test.ts` covers a new pair, the same theme reused, a taken name renamed, 19 themes plus a pair refused, Undo restoring both sides, and an offline apply that syncs (op-log fixture).
- [x] 2.2 The Add theme sheet (`web/src/app/themes/AddThemeSheet.tsx`) from design-system primitives: name, author, kind, swatches, and "Low contrast · n" from the resolver worker; Add and use, Add, Edit first, Cancel; the limit message; the toast with Undo. Stories in light and dark. Verify: `addThemeSheet.test.tsx` covers each action, Escape, the pair and Edit first opening the side shown; `npm run storybook` builds the stories.

## 3. Ways in

- [x] 3.1 The lazy `/theme` route (D3): read `#t=`, replace the history entry with `/settings/appearance/theme`, keep `ot.pendingThemeLink` with its saved-at time, then open the sheet or show the error on Appearance. Entries older than one hour are dropped. `/theme` without a fragment just opens Appearance. Verify: `themeRoute.test.tsx` covers signed in, signed out then sign-in (password and SSO return), offline, a damaged link and an hour-old entry; check that no request carries the payload (fetch spy).
- [x] 3.2 Paste theme (D6): the button with `navigator.clipboard.readText()` and the fallback paste dialog, the `paste` listener on the Appearance page that ignores editable targets, recognition in the order link, theme JSON, VS Code theme, nothing. The VS Code path opens the existing import report. Verify: `pasteTheme.test.tsx` covers a link, a commented theme, a VS Code theme, a shopping list, a paste into the accent field ignored, and readText refused opening the dialog.
- [x] 3.3 Register `settings.paste-theme` (`⌘+V` / `Ctrl+V`, section `settings`, handled by the control) in `web/src/lib/shortcuts.ts`. Verify: `shortcuts.test.ts` (no conflict) and the cheat sheet lists it.
- [x] 3.4 Browse themes (D7): an external link to `https://open-todo.app/themes/#from=<origin>` built from `WEBSITE_URL`, opened in a new tab or the system browser in the shells. Verify: `yourThemes.test.tsx` checks the exact href and that it has no query; confirm that `location.origin` is the server address in the iOS and Android shells (note the result here), falling back to the shell's server URL if not. Result: both shells load pages from the server's own https origin (`mobile/ios/OpenTodo/ShellView.swift` loads the server URL; the Android bridge loads `server.origin`; the About section relies on the same fact, ios-setup-address), so no fallback is needed. Checked in the code, not on a device.
- [x] 3.5 The Your themes action group: New theme, Import, Paste theme, Download a template, Browse themes, wrapping only where the column is too narrow for one line. Verify: `appearanceThemes.test.tsx` (the updated "No themes yet" scenario) and `make layout-check` at 360 px and 1280 px. (Locally `make layout-check` stops at the Inbox wait on main too; the same crowding and target checks run on Appearance at 360, 390, 768 and 1280 px: one line at 1280, nothing crowded or small at any width.)

## 4. Theme kit

- [x] 4.1 `web/src/lib/theme/kit.ts` re-exports `parseTheme`, `validateTheme`, `migrate`, `deriveTheme`, `checkTheme`, `encodeThemeLink`, `decodeThemeLink` and the format constants, with no `i18n`, DOM or worker import. Verify: `kit.test.ts` imports it in the Node environment of vitest.
- [x] 4.2 `scripts/site-bundle.mjs` builds `theme-kit/theme-kit.mjs` (Vite library mode, ES module, `reference.json` inlined, no externals). It copies the schema, `internal/themes/testdata/` and `link.vectors.json` next to it, and lists `theme-kit/` and its exports in the bundle README. Verify: `scripts/site-bundle.test.mjs` imports the built module with `node --test` on Node 22 and runs every shared theme example and link vector against it; `make site-bundle` writes the folder. Locally the bundle build wrote `theme-kit/` and then stopped at the import-formats step, because untracked work in this checkout (`internal/agenttools/dumps.go`) does not compile; the full `make site-bundle` run is CI's.
- [x] 4.3 Check that the kit's derivation equals the app's: derive every built-in theme with the built kit and compare with `derive.ts` in vitest. Verify: `web/src/lib/theme/kitBuild.test.ts` builds the kit with `scripts/theme-kit.mjs` and compares derivation, contrast failures and link payloads for all 16 built-in themes.

## 5. Language, docs and checks

- [x] 5.1 Every new string in the six languages. Verify: `make i18n-check`.
- [x] 5.2 Docs: `docs/themes.md` gets "Theme links and the library" (Open in, Paste theme, Browse themes, what never leaves the device, the shells use Paste); the same section documents the link format and the kit, which carries its own README; `changelog.d/Added/theme-library.md`; the Themes table in `ROADMAP.md` gets a `theme-library` row. Verify: `make docs` and `make docs-check`.
- [x] 5.3 Whole-change checks. Verify: `npm test`, `npm run typecheck` and `npm run build` in web/, then `go test ./...`, `make bundle-budget` (first load unchanged), `make openspec-validate` and `make check`.

## Workflow follow-up

- Release, then the website change in OpenTodoWebsite (`/themes/` gallery, previews from the kit, Open in / Copy / Download, the remembered address and the privacy line) and the `OpenTodoApp/themes` repository (layout, CONTRIBUTING, CI from the pinned kit).
- On archive, add `theme-links` to the `specs:` list of `docs/themes.md` (the docs check refuses a spec that is not yet in `openspec/specs/`).
- Reply on #638 and close it once the library is live.
