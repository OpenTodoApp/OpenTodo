# Proposal

## Why

Issue #2377: the iPhone app is open and working offline, for example from its cached copy (#2297). The server does not answer, as when it is switched off behind Tailscale. A pull to refresh, or a page the shell opens in the app (a widget, a reminder, a quick action), then waits on the network for about a minute, and then "No connection to your server." covers the app that was still working.

The 3-second deadline of `ios-unreachable-server` covers only `load()`: a pull to refresh calls `reload()`, and `open(path:)` has no deadline. When either fails, the shell counts the page as gone (`loaded = false`) and its offline screen shows, although a navigation that fails before it commits leaves the page that showed in place. A reload or navigation cancelled by a newer one did the same.

## What Changes

- **A failed navigation leaves the page in place.** While a page of the server shows, a reload or navigation of it that fails because the server cannot be reached, or that is cancelled, leaves that page showing, with its local data; the web app says it is offline itself. The offline screen shows only when no page of the server shows.
- **The deadline covers the shell's own reloads.** With a copy of the app (as for `load()`), a pull to refresh or a page the shell opens while a page of the server shows, that has had no answer for 3 seconds, stops; the page that showed stays.
- Navigations the page starts itself, downloads and exports get no deadline; their failure leaves the page in place like any other.

Out of scope: the Android app (its later navigations, noted in #2377, are a separate issue), the web app and its service worker, the one-server (app-bound) build's service worker, and the screens of the web app. Advances the ROADMAP item for the native shells (`ios-shell`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: a new requirement, "A failed reload keeps the iPhone app's page".

## Impact

- `mobile/ios/OpenTodo/ShellView.swift` (`keepsPage`, the deadline in the pull to refresh and `open(path:)`, the end of the deadline with a page showing, `load()` counting the page as replaced); `mobile/ios/OpenTodoTests/ShellTests.swift`.
- No server, web, bridge or op change; nothing synced or stored changes. Not **BREAKING**.
