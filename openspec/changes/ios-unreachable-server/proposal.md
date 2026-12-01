# Proposal

## Why

Issue #2297: the App Store iPhone app, pointed at a server on a laptop over Tailscale, works for hours after the laptop goes off, then shows a black screen. Opening it again does not help; it comes back only when the server does. Safari, with its service worker, opens offline.

The App Store build has no service worker, so its offline start is the web view's cache (#1458): the shell reloads from the cache only after a load fails with an offline error. A server switched off behind Tailscale does not refuse the connection, it never answers, and iOS gives up on it only after a minute or more. Meanwhile the launch screen goes after its five seconds and leaves an empty web view in the theme's colour, black with a dark theme. "Works for hours" is the page staying alive in memory; once iOS ends the app or the web view's page process in the background, the next open or the shell's reload of the page waits on the server the same way. The Android app had the same black screen (#2221) and was fixed by a deadline in #2239; its proposal left the iPhone out.

## What Changes

- **A server that does not answer counts as unreachable after 3 seconds.** A load of the server's page at launch, after Try again or after the page's process has ended, that has had no answer (no response, no redirect, no error) for 3 seconds counts as offline, like a refused connection: the shell opens the app from the web view's cache, with the local data, before the launch screen's cap. With nothing cached, the offline screen shows ("No connection to your server.", Try again).
- **More connection errors count as offline:** the POSIX errors a VPN tunnel can hand on unwrapped (connection refused, host or network unreachable or down, timed out, reset).
- **The page's process ending** opens the page again the way a launch does, with the deadline and the cache behind it, instead of a reload that waits on the network. A sign-in page of another origin still reloads.
- Later navigations, downloads and exports get no deadline.

Out of scope: the Android app (#2239), the web app and its service worker, the one-server (app-bound) build, which has the service worker, and the phone UI screens. Advances the ROADMAP item for the native shells (`ios-shell`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: Offline start gains the iOS rule for a server that never answers.

## Impact

- `mobile/ios/OpenTodo/ShellView.swift` (`AnswerWatch`, the deadline in `load`, `kind(of:)`, the process-termination handler); `mobile/ios/OpenTodoTests/ShellTests.swift`.
- The same rule carried into the open `ios-shell` and `signed-web-app` deltas of "Offline start".
- No server, web, bridge or op change; nothing stored or synced changes. Not **BREAKING**.
