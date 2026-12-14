# Proposal

## Why

A server behind a reverse proxy that requires a client certificate (mutual TLS) cannot be used from the Android app (GitHub issue 2715). Since `android-client-certificate-notice` the app says why, but it still offers no certificate, so the person has to use the browser. Chrome on the same phone offers the certificates installed in Android's credential store; the app should do the same.

## What Changes

- **The app offers an installed client certificate.** When the web view is asked for a client certificate, the app answers with the certificate chosen for that host, or opens Android's certificate picker (`KeyChain.choosePrivateKeyAlias`) and remembers the alias chosen, per host and port, on this phone.
- **The app's own requests use it too.** The first-run check, the offline copy's refresh, downloads and the sign-in question offer the remembered certificate (a key manager backed by `KeyChain`); the background runs of widgets and notifications answer the web view's request with it and never open the picker.
- **The first-run check opens the picker.** A server that asks opens Android's picker once by itself; the screen offers **Choose certificate** after a cancel, and says when the server refused the certificate offered (which is then forgotten).
- **The certificate can be forgotten.** **Change server** offers **Forget certificate** when one is remembered for the server, and Change server itself forgets every certificate. Signing out keeps it: it belongs to the phone and the server, not the account.
- The notice of `android-client-certificate-notice` ("can't offer yet") is replaced; that change is archived here.

Out of scope: the iPhone app, importing a `.p12` file into the app (Android's settings install it), and choosing a certificate before the server asks. No ROADMAP.md item; it fixes a reported gap of the Android app.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: the Android app offers a client certificate installed on the phone.

## Impact

- `mobile/android/app/src/main/java/app/opentodo/ClientCerts.kt` (new), `HealthCheck.kt`, `SetupActivity.kt`, `SignInActivity.kt`, `MainActivity.kt`, `HiddenRun.kt`, `Download.kt`, `FileSaver.kt`, `ShellCache.kt`, `SystemSignIn.kt`, the strings in every shipped Android language.
- `HealthCheckTest`.
- `docs/android-app.md`.
- No server, web or bridge change; no new dependency, no new permission (`KeyChain` needs none).
