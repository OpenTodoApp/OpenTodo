# Proposal

## Why

Issue #2221: on a Pixel, with the server reachable only at its home-network address (`http://192.168.x.x`), the Android app killed and then opened away from home shows a black screen. The phone is online on mobile data, so the shell does not start from its copy of the web app, and the web view waits for the home address. That address never answers from another network, and Android gives up on the connection only after about two minutes. Only then does the shell open its copy. Meanwhile the launch screen goes after its five seconds and leaves an empty web view in the dark canvas colour.

## What Changes

- **A server that does not answer under the launch screen counts as unreachable after a few seconds.** When a page of the server has had no answer (no page, no redirect, no error, no download) for 3 seconds and the shell has its copy of the web app, the shell stops waiting and opens the copy, as it does for a refused connection. The launch screen stays until the copy's page can be drawn, then goes straight to the app with the local data, and the sync indicator reads offline. A page the copy does not hold opens the app's start instead.
- **Without a copy**, the error screen ("The server can't be reached…", Try again, Change server) replaces the launch screen at its five-second cap instead of an empty web view for minutes. Try again shows the launch screen again and opens the page that failed (or the app's start).
- Pages opened in the app later (navigation, downloads, exports) get no deadline: they wait for the network as before.

Out of scope: the iPhone app (its offline screen already shows until the first page loads), the web app and its service worker (an origin with a service worker answers from its precache at once), the phone UI screens, and the address rules. Advances the ROADMAP item for the native shells.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: Offline start also covers a server that never answers, and the launch screen's five-second cap has the two Android exceptions that follow from it.

## Impact

- `mobile/android/app/src/main/java/app/opentodo/MainActivity.kt` (the deadline on a page sent to the network under the launch screen), `AnswerWatch.kt`, `LaunchHold.kt` (`extend`), `ShellCache.kt` (`whenUnanswered`, `copyUrl`).
- `mobile/android/app/src/test/java/app/opentodo/AnswerWatchTest.kt`.
- No server, web, bridge or op change; nothing stored or synced changes.
