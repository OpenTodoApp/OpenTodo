## Context

Firefox's `sidebarAction.setPanel` accepts a remote URL, which then loads as the sidebar's own top-level document (not a frame), so the server's `frame-ancestors 'none'` and `X-Frame-Options: DENY` stay as they are and the session cookie works as in a tab.

## Decisions

- **D1 The app itself, not an extension view.** The app already works from 260 px on (phone layout), offline and synced. A list view in the extension would need a token and duplicate the app.
- **D2 The panel follows the stored server.** The background script sets the global panel to `<server origin>/` whenever it wakes and whenever `storage.sync.server` changes (Firefox does not keep a set panel across restarts); `null` without a valid server returns to the packaged `sidebar.html`. That page also sets the panel if it is shown first.
- **D3 Firefox only.** `build.mjs` drops `sidebar_action` from the Chrome manifest. Chromium's side panel loads only extension pages, which could show the app only in a frame the server refuses.
- **D4 Not opened at install** (`open_at_install: false`): the person opens it from the sidebar.

## Risks

- A page in the sidebar has no address bar: a sign-in through an external identity provider runs there too; it is the same origin the person typed.

## Data model, size

None. Extension +3 small files; no dependency. Interface budget: no screen added; the reminder card's row wraps only when it does not fit.
