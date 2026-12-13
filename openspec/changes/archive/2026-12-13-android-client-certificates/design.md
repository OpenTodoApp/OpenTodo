# Design

## Context

The Android app shows the server in the system WebView and makes a few requests of its own with `HttpURLConnection`: the first-run health check, the offline copy's refresh (`ShellCache`), downloads (`Download`) and the sign-in question (`SystemSignIn.askServer`). The hidden background run (widgets' ticks, notification buttons) is a WebView too. Android's credential store holds certificates the person installed in its settings; an app gets one only through `KeyChain.choosePrivateKeyAlias`, which shows the system picker, and then reads the key with `KeyChain.getPrivateKey` (blocking, never on the main thread). The key stays in the store (often hardware-backed); the app holds an alias.

## Decisions

### D1. The first-run check

`HealthCheck.check` takes the remembered certificate (`ClientCerts.Offer`, alias, key and chain read before the check, off the main thread) and its `ClientCertProbe` offers it when the server asks, still recording that it asked. A failed check after a request for a certificate is `CLIENT_CERT` as before. `SetupActivity` then:

- with no certificate offered, opens Android's picker by itself once per server and shows the reason with **Choose certificate**; a choice is remembered and the check runs again;
- with one offered, forgets it (refused, or no longer usable) and says the server did not accept it, with **Choose certificate**. The picker never opens by itself after a refusal, so a wrong certificate cannot loop.

The picker gets the host and port, so Android suggests the certificate it last used there.

### D2. The web view

`onReceivedClientCertRequest` (the main activity, the sign-in screen and the hidden run) calls `ClientCerts.answer`: on a background thread, the remembered alias's key and chain are read and the request proceeds with them. Without a usable one (none, or removed in Android's settings, which also forgets the alias), a screen opens the picker, a hidden run cancels: a background run never asks the person. Requests of the same host while the picker is open wait for its answer. The web view keeps its answer for the host until the app restarts; **Try again** on the error screen and forgetting a certificate clear it (`WebView.clearClientCertPreferences`), so the next request asks again.

### D3. The app's own requests

`ClientCerts.secure(context, connection)` gives an `https` connection to a host with a remembered certificate an `SSLSocketFactory` whose key manager (`Offering`) offers only that certificate; trust stays the system's (the user's authorities included, `network_security_config.xml`). A connection to a host without one is left as it was. Each request reads the key from `KeyChain`, so a certificate removed in Android's settings stops being offered at once.

### D4. What is kept, and how it is forgotten

`{ "host:port": alias }` in the app's device preferences (`opentodo-device`, with the other choices that survive sign-out), never backed up, never sent anywhere. Sign-out keeps it: it belongs to the phone and the server. **Change server** forgets every alias; its dialog offers **Forget certificate** when one is remembered for the current server, which forgets it, clears the web view's answers and reloads, so the picker opens at the next request.

## Data model impact

None: no op, no server field, no bridge change.

## Interface budget

Native screens only: one button on the first-run screen (shown only when the server asks for a certificate), one in the Change server dialog (only with a remembered certificate). Android's picker is the system's.

## Risks

- `KeyChain` calls block; every one runs on a background thread (the check's executor, the activity's I/O thread, `ClientCerts`' own executor).
- Without a device, the flows are checked by unit tests (`HealthCheckTest`) and CI's build only; the phone check is listed in `mobile/AUDIT.md`.
- Image size and memory: no dependency; one small class.
