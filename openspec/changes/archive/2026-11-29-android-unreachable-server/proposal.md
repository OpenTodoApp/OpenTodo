# Proposal

## Why

Issue #2221: on a Pixel, with the server reachable only at its home-network address (`http://192.168.x.x`), the Android app killed and then opened away from home shows a black screen. The phone is online on mobile data, so the shell does not start from its copy of the web app, and the web view waits for the home address. That address never answers from another network, and Android gives up on the connection only after about two minutes. Only then does the shell open its copy. Meanwhile the launch screen goes after its five seconds and leaves an empty web view in the dark canvas colour.

## What Changes

- **A server that does not answer counts as unreachable after a few seconds.** When a page of the server has had no answer (no page, no redirect, no error) for 3 seconds and the shell has its copy of the web app, the shell stops waiting and opens the copy, as it does for a refused connection. The launch screen goes straight to the app with the local data, and the sync indicator reads offline.
- **Without a copy**, the error screen ("The server can't be reached…", Try again, Change server) follows after 10 seconds instead of an empty web view for minutes.

Out of scope: the iPhone app (its offline screen already shows until the first page loads), the web app and its service worker (an origin with a service worker answers from its precache at once), the phone UI screens, and the address rules. Advances the ROADMAP item for the native shells.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: Offline start also covers a server that never answers.

## Impact

- `mobile/android/app/src/main/java/app/opentodo/MainActivity.kt` (the deadline on a page sent to the network), `AnswerWatch.kt`, `ShellCache.kt` (`answerDeadline`, `whenUnanswered`).
- `mobile/android/app/src/test/java/app/opentodo/AnswerWatchTest.kt`.
- No server, web, bridge or op change; nothing stored or synced changes.
