## 1. Android shell

- [x] 1.1 `ClientCerts`: aliases per host and port in the device preferences, the key and chain from `KeyChain`, the picker, the web view's answer (waiting requests, no picker in a hidden run) and `secure` for the app's connections. Verified: `HealthCheckTest.aliasesPerHostAndPort`, `HealthCheckTest.theChosenCertificateIsOffered`, CI's Android job (build, lint, unit tests).
- [x] 1.2 The first-run check offers the chosen certificate; the screen opens the picker once by itself, offers Choose certificate and forgets a refused certificate. Verified: `HealthCheckTest`, CI's Android job.
- [x] 1.3 `onReceivedClientCertRequest` in the main activity, the sign-in screen and the hidden run; Try again clears the web view's answers. Verified: CI's Android job.
- [x] 1.4 The offline copy, downloads and the sign-in question use `ClientCerts.secure`. Verified: `DownloadTest`, `ShellCacheTest` unchanged, CI's Android job.
- [x] 1.5 Change server forgets every certificate and offers Forget certificate; strings in every shipped Android language. Verified: `make i18n-check`, CI's Android job.

## 2. Docs, release

- [x] 2.1 `docs/android-app.md`: the first-run reason and "Client certificates (mutual TLS)". Verified: `make docs-check`.
- [x] 2.2 Changelog fragment `changelog.d/Added/android-client-certificates.md`. Verified: `make repo-check`.
- [x] 2.3 `mobile/AUDIT.md` records that the check on a phone against a server behind mutual TLS was not run (no device).
