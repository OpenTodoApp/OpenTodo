# Proposal

## Why

A server behind a reverse proxy that requires a client certificate (mutual TLS) refuses the Android app's connection during the TLS handshake, before any HTTP request exists (GitHub issue 2715). The app offers no client certificate, so the first-run check fails with a reason that does not fit ("Certificate not trusted" or "No connection"), and the web view, whose default answer cancels the request, shows "offline" or nothing useful. The person has nothing to search for.

## What Changes

- **The first-run check names mutual TLS.** When the server asked for a client certificate during the failed check, the screen says the server asks for a client certificate, which the app can't offer yet, and suggests using OpenTodo in the browser.
- **The app's error screen names it too.** When the web view's page fails after the server asked for a client certificate, the error says so instead of "offline".
- No client certificate is offered, as before.

Out of scope: offering an installed client certificate (`onReceivedClientCertRequest` with `KeyChain.choosePrivateKeyAlias`), the iPhone app, and the hidden background run.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: the Android first-run check and error screen name a server that asks for a client certificate.

## Impact

- `mobile/android/app/src/main/java/app/opentodo/HealthCheck.kt` (`Outcome.CLIENT_CERT`, `ClientCertProbe`), `SetupActivity.kt`, `MainActivity.kt` (`onReceivedClientCertRequest`), the strings in every shipped Android language.
- `mobile/android/app/src/test/java/app/opentodo/HealthCheckTest.kt`.
- `docs/android-app.md`.
- No server, web or bridge change; no new dependency.
