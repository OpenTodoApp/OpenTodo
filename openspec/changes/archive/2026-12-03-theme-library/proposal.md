# Proposal: theme-library

## Why

Themes exist (`theme-engine`, `theme-catalogue`, `theme-editor`), but a theme someone made reaches another person only as a file to download and import. A public library, as Obsidian and vscodethemes.com have, needs a one-click way in. The themes will live in the public repository `OpenTodoApp/themes` and be shown on open-todo.app. This change is the app's side: it lets a theme be carried into the app without the app ever fetching anything, and it ships the code the library needs to check and preview themes exactly as the app would.

## What Changes

- **Theme links.** A versioned link format that carries one theme, or a light and dark pair, compressed in the URL fragment (`#t=…`). The fragment never reaches a server, and decoding happens on the device.
- **Open a theme link.** `https://<instance>/theme#t=…` opens Settings › Appearance with the link's themes in an **Add theme** sheet: their swatches and contrast warnings, then **Add and use**, **Add** or **Edit first**. Nothing is written before the user chooses. The link survives sign-in, works offline once the app is loaded, and opening the same theme twice reuses the one already kept.
- **Paste theme.** A Paste theme action in Your themes, and Cmd/Ctrl+V anywhere on the Appearance page. It accepts a theme link from any host, a theme document (comments allowed) or a VS Code colour theme, and leads to the same sheet, or to the existing import report for VS Code themes.
- **Browse themes.** A link in Your themes to `https://open-todo.app/themes/#from=<instance origin>`, so the website can offer Open in \<instance\> without the user typing an address. The origin is in the fragment, so it reaches neither the website's server logs nor its analytics.
- **Theme kit in the site bundle.** A new `theme-kit/` folder holds one dependency-free ES module (validate, migrate, derive, check, encode and decode links), the JSON Schema and the shared example documents. The themes repository's CI and the website use it, so they accept, refuse and colour themes exactly as the app does.

Nothing here is **BREAKING**. There is no new environment variable, no new API route and no change to the op log format. Adding a theme writes the same ops as a saved custom theme today.

## Out of scope

- The library itself: the `OpenTodoApp/themes` repository (layout, contribution rules, its CI) and the website's `/themes/` gallery, pages, previews and remembered instance address. Those are separate work in those repositories, built on this change's kit and link format.
- Fetching a theme from a URL, by the app or the server: AGENTS.md rule 5 and the page's `connect-src` exclude it. Every way in is data the user carries.
- A `family` key in the theme format: a light and dark pair travels as one link with two documents; the format is unchanged.
- **Copy theme link** for a user's own themes, ratings, download counts and any other telemetry.
- A link handler such as `web+opentodo:`, and claiming theme links in the iOS and Android shells. In the shells, Paste theme is the way in.
- Making the themes repository the source of the built-in catalogue.

This reverses one line of `theme-editor`'s out of scope ("a public theme gallery … a theme travels as a file") deliberately. A theme still travels as data the user holds; a link is one more container for it. Advances ROADMAP "Themes (prioritised)" as a fifth change after `theme-instance-default`; issue #638.

## Capabilities

### New Capabilities

- `theme-links`: the theme link format; opening a theme link on an instance; Paste theme; the Add theme sheet; the Browse themes link and what it passes to the website.

### Modified Capabilities

- `theme-editor`: "Theme template" — the Your themes action row gains Paste theme and Browse themes beside New theme, Import and Download a template.
- `site-bundle`: a new requirement for the `theme-kit/` folder: module, schema and shared examples, matching the app.

## Impact

- **Web:** `web/src/lib/theme/` gets a link codec (`link.ts`) and a pure kit entry point. `web/src/app/themes/YourThemes.tsx` gets Paste and Browse; there is a new Add theme sheet, a `/theme` client route and a paste handler on the Appearance page. A new shortcut is registered in the shortcut registry. Strings go into the six languages.
- **Server:** none beyond the SPA fallback that already serves `/theme`. No route, op field or setting.
- **Build:** `scripts/site-bundle.mjs` builds `theme-kit/` with the existing Vite toolchain. No new dependency. Compression uses the browser's and Node's built-in `CompressionStream` and `DecompressionStream`.
- **Docs:** `docs/themes.md` gains "Theme links and the library"; `docs/themes/` documents the link format.
- **Downstream:** OpenTodoWebsite (the gallery) and `OpenTodoApp/themes` (its CI) depend on the first release that carries the kit.
