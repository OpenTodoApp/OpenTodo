# Design: theme-library

## Context

See proposal.md for the why. The pieces this builds on:

- `web/src/lib/theme/`: `format.ts` (validate, migrate, `MAX_THEME_BYTES`), `files.ts` (read a file with comments, `importedDraft`, `uniqueName`), `derive.ts` and `check.ts` (pure; `derive.ts` imports `reference.json`, `ui/tokens/pairs` and `colourMath`), `vscode.ts` (the import report). `files.ts` imports `i18n`. The rest of the derivation path is free of the DOM and of messages.
- `web/src/app/themes/YourThemes.tsx`: the action row (New theme, Import, Download a template) and drag-and-drop import. It is lazy, inside the Theme row of Settings › Appearance (`/settings/appearance/theme`).
- `SettingsView` reads `location.hash` as the id of the setting to focus. Settings fragments are already taken.
- The SPA fallback in `internal/web/web.go` serves `index.html` for any client route, so `/theme` needs no server change.
- `web/src/lib/shortcuts.ts`: every shortcut is declared once with a scope. Entries handled by the control itself are listed but not dispatched.
- `scripts/site-bundle.mjs` builds layout v1. Adding a folder is additive, and the website's `layoutProblems` checks only the paths it requires.
- Shared theme examples live in `internal/themes/testdata/` (`valid/`, `invalid/`, `template/`). The Go and TS suites both run them.
- `AboutSection.tsx` already has `WEBSITE_URL = 'https://open-todo.app'` and `ExternalLink`.

## Goals / Non-Goals

**Goals:**
- A link format that the website, the themes repository and the app produce and read with one implementation.
- No new request path anywhere: not from the app, not from the server, not from opening a link.
- Nothing new on the first load. Everything added is in the lazy theme chunk or on the lazy `/theme` route.

**Non-Goals:**
- A public API for the kit beyond the bundle: no npm package for now.
- Showing a theme from a link on the website. That's the website change, which reads the same payload with the kit.

## Decisions

### D1. The theme travels in the URL fragment; nothing is fetched
A library page links to `https://<instance>/theme#t=<payload>`, and Copy theme copies `https://open-todo.app/themes/<slug>/#t=<payload>`. Both carry the whole document. The fragment is not sent in HTTP requests, so neither the instance nor the website sees the theme in a request, and the app decodes it locally.
*Alternatives:* the app fetches `https://open-todo.app/themes/<slug>.json`. That breaks AGENTS.md rule 5, the page's `connect-src` blocks it, and it needs the network. The server fetches a pasted URL: an SSRF surface and a demo-abuse vector, to fetch about 2 KB the user already had on the clipboard.

### D2. Payload: `1.` + base64url(deflate-raw(JSON array))
- **The array** always holds one or two documents, so a pair needs no second parameter and the decoder has one shape.
- **Compression:** raw DEFLATE through `CompressionStream('deflate-raw')`, built into current browsers and Node 22, so no dependency. A typical seed-only theme is 0.6 to 1.5 KB of JSON, and its payload 0.5 to 1.2 KB.
- **The `1.` prefix** lets a later format change be refused with "needs a newer OpenTodo" rather than shown as garbage.
- **Limits:** the payload is at most 64 KB and the decompressed JSON at most 40 KB. Decompression stops at the 40 KB cap, so a compression bomb cannot exhaust memory.

*Alternatives:* percent-encoded JSON in the fragment, 2 to 3 times longer, which breaks in chat apps that cut long links. LZ-string, a new dependency for a similar ratio. A query parameter, which is sent to servers and logged.

### D3. `/theme` route, and a pending link that survives sign-in
`/theme` is handled before the first render, and its code loads only on that visit (`app/themeLink.ts`, `lib/theme/pendingLink.ts`).
1. It reads `#t=` and keeps the payload in `localStorage` (`ot.pendingThemeLink`: payload and saved-at time).
2. It replaces the history entry with `/settings/appearance/theme` through the router's `navigate(…, { replace: true })`. The router reads the address when it is imported, so a bare `history.replaceState` would leave it on `/theme`.
3. Once signed in, `App` checks the key (one storage read) and, while a link waits, takes the visitor to Appearance.
4. Your themes consumes the link once and deletes it. An entry older than one hour is deleted without opening.

`localStorage` rather than `sessionStorage`, because sign-in through SSO or a native shell's system browser can return in another browsing context. The payload is never sent: it is read only by the client after sign-in. Using the `/theme` path keeps Settings' fragment as the focus anchor it already is (no `#t=` on `/settings/...`).
*Alternative:* `/settings/appearance/theme#t=…`. It collides with `SettingsView`'s anchor handling, and it is lost through the sign-in redirect.

### D4. The Add theme sheet is one decision, not two drafts
A pair cannot open as two editor drafts at once, since the editor holds one. The sheet shows what is about to arrive (swatches, kind, author, a low-contrast count measured with the existing resolver worker) and asks once:
- **Add and use:** each theme is saved as a custom theme, and each side is set to its theme.
- **Add:** each theme is saved as a custom theme, and the sides are unchanged.
- **Edit first:** the existing draft path, `importedDraft` plus the editor, opens the theme of the side the app is showing.

Adding uses the existing custom-theme create op and the existing side-choice op, in one `mutate()` batch, so Undo is the existing batch undo. Offline behaviour, convergence and the limit of 20 are inherited unchanged.
*Alternative:* always open the editor draft (as file import does). That is one more step for the common case of "I like this one", and it doesn't work for pairs.

### D5. Same theme, not a copy
The canonical document is the JSON with sorted keys, without `id`, `name` and `$schema`. When it equals that of an existing custom theme, the existing theme is reused: Add is a no-op for it, and Add and use only sets the side. Opening the same library link twice therefore never piles up copies, and no stable library id has to enter the format.

### D6. Paste: the paste event, with readText as a fallback
- **On the Appearance page:** a `paste` listener on the page container, not on `document`. It ignores events whose target is editable and takes `clipboardData.getData('text')`. It needs no permission prompt and works in every browser and in both shells' web views.
- **The Paste theme button** tries `navigator.clipboard.readText()`. If that is missing or refused (Firefox, some web views), it opens a small dialog with a text area, where the user's own paste triggers the same path.
- **Recognising the text,** in order:
  1. a theme link: a URL with `#t=` or `&t=` in the fragment;
  2. a theme document: `parseTheme`, comments allowed;
  3. a VS Code theme: the existing `vscode.ts` detection;
  4. otherwise, "no theme".
- **The registry entry** has id `settings.paste-theme`, keys `⌘+V` / `Ctrl+V`, section `settings`, handled by the control, so it is listed but not dispatched. The `settings` view has no conflicting shortcut on that key.

### D7. Browse themes passes the origin in the fragment
The link is `WEBSITE_URL + '/themes/#from=' + encodeURIComponent(location.origin)`, opened like other external links. In the shells, the app is served from the server, so `location.origin` is the server's address. The tasks verify this in both shells, and if a shell serves from a custom scheme, the shell's configured server URL is used. Only the origin is passed, never a path, user or version.

### D8. The theme kit is the app's code, built once more
`web/src/lib/theme/kit.ts` re-exports only pure functions: `parseTheme`, `validateTheme`, `migrate`, `deriveTheme`, `checkTheme`, `encodeThemeLink`, `decodeThemeLink`, plus the format constants. `site-bundle.mjs` builds it with Vite in library mode (ES module, `reference.json` inlined, no externals) into `theme-kit/theme-kit.mjs`. It copies the schema, `internal/themes/testdata/` and the shared link examples next to it. A `node --test` check imports the built module and runs every shared example, so the kit and the app cannot drift. The link codec gets its own vectors (`web/src/lib/theme/link.vectors.json`), and the app's tests and the kit test both run them.
`files.ts` keeps `i18n`. The kit returns codes only, and messages stay in the app.
*Alternative:* the website and the themes repository reimplement validation or derivation. They would drift on the first change to `derive.ts`.

### Interface budget (docs/interface-guide.md)
- **The screen:** this touches Settings › Appearance only. It adds no list chrome, no task properties and no sidebar destination.
- **The action row:** it grows from three to five actions (New theme, Import, Paste theme, Download a template, Browse themes) in one group, wrapping to a second line only below the phone breakpoint. It still does not touch the next setting, as the modified "Theme template" scenario says.
- **The sheet:** one dialog with one scroll region, used only when a pair or long names overflow on a phone.
- **The shortcut:** one new entry, registered as above.
- **The icon:** Paste theme uses lucide's `clipboard-paste`, added to the interface icon set (`web/src/ui/icons/names.json`, ISC like the rest).

### Data model
No new entity or op field. Adding a theme writes the existing `theme` entity ops and the existing theme-choice ops. The pending link lives only in the device's `localStorage` and is never synced or exported.

### Size and memory
- **Binary and image:** no new dependency, and the container image is unchanged. The kit ships only in the site bundle archive, not in the binary.
- **App:** the link codec and the sheet join the lazy theme chunk, and the `/theme` capture loads only on that visit. Measured against `main` with `make bundle-budget`: the entry chunk grows by 0.1 KB gzip (103.3 to 103.4 KB, budget 148 KB), and the entry with its static imports by 0.4 KB (690.5 to 690.9 KB, budget 712 KB). That is the start-up hook, the `clipboard-paste` icon (the interface icon set is in the first load) and the shortcut registry entry.
- **Memory:** the decoder holds at most 40 KB of decompressed JSON.
- **Kit:** expected at 40 to 80 KB unminified, with `reference.json` and the pair tables inlined.

## Risks / Trade-offs

- **A truncated link in chat apps:** a link can be cut short in transit. → Payloads are small (D2). A cut payload fails to decompress and gets the "incomplete link" message. Download is always offered too.
- **A link from a stranger:** someone could send a link to an ugly or unreadable theme. → Nothing applies before Add and use, the low-contrast mark shows first, high contrast still overrides, and Undo is one tap.
- **Paste on Appearance captures a stray paste:** → It only opens the sheet, which writes nothing until the user chooses.
- **The shells do not open `https://<instance>/theme` links:** links to an arbitrary self-hosted domain can't be claimed by the native app. → Paste theme is the way in on phones. Claiming links is out of scope (proposal).
- **Kit drift:** the kit could diverge from the app. → It is built from the same source in the same CI run, and checked against the shared examples.
- **`CompressionStream` availability:** the app builds for Vite 8's default target (baseline widely available: Chrome 107, Firefox 104 and Safari 16 or newer). `deflate-raw` needs Chrome 103, Firefox 113 or Safari 16.4, so Firefox 104 to 112 and Safari 16.0 to 16.3 cannot read links. → There the codec gives the `browser` code ("needs a newer browser") rather than failing silently, and Download and Import still work. The iOS app's web view is the system's Safari, so iOS 16.4 or newer.

## Migration Plan

Nothing to migrate. The change ships in one release. The website and the themes repository pin that release's bundle and start using the kit and the link format. Rolling back the app removes `/theme` and Paste. Library links then open the app's Settings page (the SPA fallback) without the sheet, and Download and Import still work.
