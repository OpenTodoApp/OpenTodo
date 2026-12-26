## Why

Firefox has a sidebar that stays beside the page. People reading or researching want their lists open next to it without switching tabs (GitHub issue #3346). The extension only offers a popup that closes on the first click elsewhere.

## What Changes

- The Firefox package declares a sidebar panel (`sidebar_action`, not opened at install). Once a server is set, the sidebar shows the app on that server as a top-level page, signed in with the browser's own session; with no server it shows one line and **Settings**.
- The reminder card's buttons wrap at narrow widths instead of running past its edge, so the app works at the narrowest sidebar.
- Extension 0.8.0. The Chrome package is unchanged: Chromium's side panel can show only extension pages, and the server refuses to be framed.

Out of scope: a Chromium side panel; an extension-made list view (the app already fits a narrow sidebar). ROADMAP.md: none (an enhancement of the existing extension).

## Capabilities

### New Capabilities

### Modified Capabilities
- `share-capture`: the extension's Firefox sidebar.

## Impact

- Extension: `manifest.src.json` (`sidebar_action`, stripped from the Chrome form by `build.mjs`), `background.js` and `sidebar.html`/`sidebar.js`/`sidebar.css`, `share-url.js` `sidebarPanel`, two `_locales` keys, 0.8.0. No new permission, no new request: the sidebar loads the address already stored, as a tab would.
- Web: `ReminderToasts.tsx` compact card buttons wrap.
- Server: none.
