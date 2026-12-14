## 1. Android shell

- [x] 1.1 `HealthCheck` records whether the server asked for a client certificate and answers `CLIENT_CERT` for a failed check after it; verified by `HealthCheckTest.aServerAskingForAClientCertificate`
- [x] 1.2 The first-run screen and the web view's error screen say the server asks for a client certificate; strings in every shipped Android language (`make i18n-check`)
- [x] 1.3 `docs/android-app.md` lists the new reason

## 2. Check

- [x] 2.1 CI's Android job green (pull request #2865)
- [ ] 2.2 On a phone, against a server behind mutual TLS, the first-run screen names the client certificate. Not run: no phone; superseded by `android-client-certificates`, whose device check is listed in `mobile/AUDIT.md`
