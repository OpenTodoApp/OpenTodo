---
title: Threat model
summary: What an OpenTodo server protects, from whom, by which mechanism and which test, and what it does not defend against.
audience: developer
section: Internals
specs: []
screens: []
order: 40
---
# Threat model

This page says what an OpenTodo server protects, against whom, and how we know. Each attacker profile lists:

- **Defended:** what the attacker cannot do.
- **Mechanism:** the code that stops them.
- **Verified by:** the tests or checks that fail if the mechanism breaks.
- **Not defended:** what remains possible, said plainly.

Where a control has no automated test, the page says so, and the gap is a follow-up task of the OpenSpec change `external-security-review`.

Reviewed by the project's single maintainer; an independent review is sought ([#588](https://github.com/OpenTodoApp/OpenTodo/issues/588)).

The model describes the code on `main` at the time of writing. An external review works from a pinned commit (see [Independent review scope](review-scope.md)), and the model at that commit is the one that counts. [How we verify security](how-we-verify.md) describes the methods behind the tests named here. [Security limits](limits.md) lists in one place what is not protected. [SECURITY.md](../../SECURITY.md) is the user-facing summary and the disclosure policy.

## Assets

| Asset | Where it lives | Why it matters |
|---|---|---|
| Task content: titles, descriptions, notes, comments, project and label names, attachments | The op log and materialized tables in `<data>/opentodo.db`; files under `<data>/attachments/`; each device's IndexedDB | A person's whole working life |
| Account credentials | `users`, `sessions`, API tokens and app passwords, stored as hashes (argon2id for passwords, SHA-256 for random secrets); TOTP secrets in plain form (`mfa_totp.secret`); passkey public keys | Account takeover |
| Credentials for other services | `<data>/secrets/*.json` (mode 0600, outside the database and backups): SMTP, OIDC client secret, backup destinations, assistant provider keys, issue tokens, calendar sync passwords and refresh tokens, notification channel secrets, speech-to-text key | Pivot into the user's calendar, mail, issue tracker or AI account |
| End-to-end encryption keys | The account key never leaves devices; the server stores only the wrapped key record (`encryption_keys`) | Confidentiality of encrypted accounts |
| The op log's integrity | `ops` and the per-scope tables in `internal/sync` | Every device converges on it; a forged op becomes everyone's state |
| Sharing structure | Memberships, roles, workspaces (`internal/sync/members.go`, `scope.go`) | Who can read and write what |
| Capability links | Public list links, task pages, calendar feed URLs, invitation, reset and sign-up links | Each secret in an address is a credential |
| The audit log | `audit_events` in the database, a hash chain with its checkpoint in `audit_chain` | Evidence after an incident |
| Availability | The single server process; in host mode, one process for many tenants | Everyone's tasks, reminders and syncs |

## Trust boundaries and entry points

1. **Internet to server.** Every HTTP route registers through the policy wrapper (`internal/httpapi/policy.go`) with one declared policy: `public("reason")`, `signedIn`, `ownerOnly` or `adminsOnly`, plus modifiers for token scopes, step-up and the demo. Route families:
   - the REST API (`/api/v1/…`);
   - the sync endpoint (`/api/v1/sync`) and the event stream;
   - CalDAV (`/dav/`, app passwords only);
   - MCP (`/mcp`, bearer tokens only) and its OAuth endpoints;
   - public links (`/api/v1/public/{token}`), task pages (`/api/v1/pages/{secret}`) and calendar feeds (`/feeds/{secret}/tasks.ics`);
   - request forms (`/f/{token}`, `/api/v1/forms/{token}`, its submit and logo, `/api/v1/forms/confirm`), when the owner has turned service desks on;
   - the embedded web app and its service worker;
   - `/.well-known/security.txt`, which names where to report vulnerabilities in the software.
2. **Server to the outside.** Outbound requests go only to targets the owner or a user configured: webhooks, notification channels, calendar feeds, issue hosts, calendar sync, assistant providers, speech to text, the map provider, the OIDC issuer, SMTP, IMAP, backup destinations, push services and, while the owner has it on, the push relay. User-typed addresses go through `internal/outbound`.
3. **Server to device.** The server delivers the web app's code and the op log. For an end-to-end encrypted account, the server is outside the trust boundary for content, with the limits in [Malicious server for an encrypted account](#malicious-server-for-an-encrypted-account).
4. **Device to native shell.** The Android and iOS apps expose a bridge (`window.opentodoShell`) to pages of the configured server's origin only.
5. **Files the server reads.** Imports (ZIP, CSV, JSON, SQLite), email messages, iCalendar feeds, CalDAV bodies, backup archives during a restore.
6. **AI agents.** MCP clients and the in-app assistant read text other people may have written, and can propose or make changes within limits.
7. **Tenant to tenant (host mode).** One process serves many tenants, each with its own data directory, database, services and HTTP server (`internal/host`, `internal/tenant`).
8. **Operator to users.** The person who runs the server can read the database and the secrets files. End-to-end encryption is the only control against the operator, and only for content.

## Attacker profiles

### Anonymous internet user

**Defended.**
- Reaching any non-public route without a credential.
- Creating an account after the owner exists, unless sign-up is open or they hold an invitation.
- Guessing passwords at scale, including across a server restart.
- Forging state-changing requests from another site with a victim's cookie.
- Choosing the address that rate limits and the audit log see.
- Reading another person's data through a public route.

**Mechanism.**
- The route policy wrapper (`internal/httpapi/policy.go`). A route is public only with a written reason, and every public route checks its own credential (a secret in the address, a bearer token or a single-use token).
- Rate limits per client address and per account, with account lockout after 10 failures in 15 minutes (`ratelimit.go`, `accountlock.go`). Their windows survive a restart: the tenant's `limits` job writes them to `limit_windows` with keys hashed under a per-database salt, and the tenant writes them once more when it closes (`internal/ratelimit`).
- Session cookies are `HttpOnly` and `SameSite=Lax`. Cookie writes must carry a matching `Origin` (`originAllowed` in `middleware.go`). Without `Origin`, a cookie write needs `Sec-Fetch-Site: same-origin` or, with no Fetch Metadata either, a JSON body, which a cross-site form or navigation cannot declare (`cookieWriteAllowed`). With `OPENTODO_BASE_URL` set, the request must also be addressed to the base URL's host, which defends against DNS rebinding.
- Forwarded addresses are believed only from trusted proxies (`clientip.go`).
- First run: `OPENTODO_SETUP_TOKEN`, or the one-time setup code from the log, on unless `OPENTODO_SETUP_CODE=off`. Without `OPENTODO_BASE_URL`, a first registration addressed to a domain name (not an IP address, a dotless name or a local-only suffix) needs the setup code from the log even with the code off, so a rebound name cannot create the owner (`setupHostVerified` in `setuphost.go`).

**Verified by.**
- `TestEveryRouteDeclaresAPolicy`, `TestSecurityRoutePolicies` (`internal/httpapi/policy_test.go`).
- `TestRouteMatrix` (`internal/httpapi/route_matrix_test.go`): every route, anonymous, with each token scope, as a member, as a viewer, cross-site and with a stale session. Public routes are called anonymously, with the owner's and a member's session, with each token scope and cross-site, and each answer is checked against what the route's reason promises (`route_matrix_public_test.go`); a public route without a declared promise fails the test.
- `TestLoginRateLimit`, `TestCrossSiteCookieWritesAreRejected` (`server_test.go`), including writes without `Origin` or `Sec-Fetch-Site`; the route matrix's pass of a form post with neither header on every write route.
- `TestSecurityHeaders` (`security_headers_test.go`): no framing, no sniffing, scripts only from the server.
- `TestCORSOffByDefault`, `TestCORSCookieRequestsStaySameOrigin`, `TestCORSUnlistedOrigin`, `TestCORSOtherRoutesUntouched` (`cors_test.go`): CORS only for listed origins and bearer tokens, never for the session cookie or the sign-in flows.
- `TestAccountLockout`, `TestForwardedForOnlyFromTrustedPeers`, `TestOriginMustMatchBaseURL` (`client_identity_test.go`).
- `TestLimitsSurviveRestart` (`internal/tenant/limits_test.go`): a sign-in window used up before the tenant closes still refuses after it opens again, and no stored key holds an address or email. `TestStoredLimiterRestores` (`internal/httpapi/ratelimit_bench_test.go`).
- `TestSetupHostVerified`, `TestSetupUnderDomainNameNeedsCode`, `TestNoHostCheckWithBaseURL` (`setuphost_test.go`); `TestSetupHostCheck` (`internal/auth/setupcode_test.go`).
- `TestClientAddressBehindTrustedProxies`, `TestInvalidTrustedProxyEntriesNeverWidenTrust` (`clientip_test.go`).

**Not defended.**
- Without `OPENTODO_BASE_URL`, the origin check compares against the request's own `Host`, so after setup a rebound name passes it. The session cookie belongs to the server's real name, so such a page has no session; it can reach public routes and try passwords against the rate limits. The docs tell operators to set the base URL.
- A JSON write with neither `Origin` nor `Sec-Fetch-Site` is accepted, so that non-browser clients signed in with a password (`ot login`) keep working. From another site it would need a CORS preflight, which the server never grants for a cookie request: with `OPENTODO_CORS_ORIGINS` set it answers preflights from the listed origins, but a browser that preflights also sends `Origin`, which the cookie check refuses, and no `Access-Control-Allow-Credentials` is ever sent.
- Rate limits count in memory and are written to the database within a second (`internal/ratelimit`), so a crash can forget the last second of attempts. A clean restart forgets nothing.
- Anyone who knows an email address can keep that account's password sign-in locked. Passkeys, single sign-on and open sessions keep working.
- The route matrix checks a public route's answer against its declared promise with a wrong secret and with the credentials it holds; what a valid secret unlocks is tested by each feature's own tests.
- A sign-out request naming neither `Origin` nor `Sec-Fetch-Site` is accepted, so `ot logout` keeps working; a browser too old to send either could be made to sign out from a same-site page.

### Signed-in member of a shared project

**Defended.**
- Reading or writing anything outside the projects shared with them.
- Moving an item from the shared project into, or out of, someone's private scope.
- Taking over another person's private item by reusing its id: the "id squat" found in an internal audit and fixed in 0.14.1.
- Attaching a project to a workspace they don't belong to.
- Forging a comment's author.

**Mechanism.**
- Every op gets its scope from the entity it touches (`resolver.resolve` in `internal/sync/scope.go`). `CanWrite(role, entity, field)` applies the role table.
- A `project_id` that crosses scopes is refused as `scope_change`.
- An id belongs to one scope on the server (`claimable` in `internal/sync/idhome.go`), and sharing refuses a project id held in someone else's personal scope (`members.go`).
- `checkWorkspace` (`grants.go`) checks workspace membership.
- REST, CalDAV, MCP and rules write through `ApplyStrict`, which refuses the whole batch. The sync endpoint and import jobs use `Apply`, which keeps a batch's accepted ops; both check every op the same way.

**Verified by.**
- `TestSquattedTaskIDIsRefused`, `TestSquatRefusedForEveryEntity`, `TestPredictedIDCannotCaptureAWrite`, `TestProjectWorkspaceMustBeTheAuthors` (`internal/sync/id_ownership_test.go`).
- `TestShareRefusesProjectIDSquat` (`share_harden_test.go`).
- `TestProjectIdAcrossScopesIsRejected`, `TestPullIsScopedToMemberships`, `TestRemovedMemberReceivesNothing` (`sharing_test.go`).
- `TestCommentForgedAuthorIsRejected`, `TestSplitFromOtherScopeIsRefused`, `TestAssignToNonMemberIsRejected`.
- `TestConvergenceProperty` (`convergence_property_test.go`) shares a project part way through a random run and checks every replica.
- `TestWritesGoThroughApplyStrict` and `TestNoSyncedTableWritesOutsideSync` (`internal/writepaths`): outside `internal/sync`, a use of `Apply` or SQL that writes a synced table fails `go test` unless allow-listed with a reason; in `internal/httpapi` only the sync endpoint uses `Apply`.
- `web/src/lib/convergence.test.ts` runs the client's own clock and `applyOps` on several devices in random orders and checks every replica against an LWW replay; `TestHLCVectors` (`hlc_vectors_test.go`) and `web/src/lib/hlc.test.ts` pin the Go model to `hlc.ts` with `web/src/lib/hlc.vectors.json`.

**Not defended.**
- A member can read and change everything in the shared project their role allows, including other members' text, and can delete within it (tombstones, undoable).
- Shared projects are never end-to-end encrypted.
- The write-path check reads Go source: a write through reflection or SQL assembled from pieces is not seen, and a table named at run time is caught only as an allow-listed place.
- `CanWrite` is tested by sampled cases, not exhaustively over role × entity × field.

### Viewer of a shared project

**Defended.** Writes to the project's tasks, sections and fields, assignments and tracked time.

**Mechanism.** The role table in `CanWrite` (`internal/sync/scope.go`). Refusals come back with the server's value, and the device undoes its local edit.

**Verified by.**
- `TestViewerWritesAreRejectedPerOp`, `TestEditorCannotEditProjectFields` (`internal/sync/sharing_test.go`).
- `TestViewerAssignmentIsForbidden`, `TestViewerCannotTrack`.
- `TestRouteMatrix` (as a viewer).
- `TestAgentWriteBatchRefusedOnViewerScope` (MCP).
- The client contract test "a viewer's edit is refused by the server, reported, and undone on the device" (`web/src/lib/sync.contract.test.ts`).

**Not defended.** Viewers read everything in the project, by design.

### Task page and public link guest

**Defended.**
- Reading more than the one published task or list.
- Writing anything except what the page allows: ticks, and replies on task pages that allow them.
- Using a revoked or unknown link.
- Learning whether a link existed.

**Mechanism.**
- The secret in the address is the credential (`public(...)` routes in `publiclinks.go` and `taskpages.go`). It is stored hashed, revocable, rate limited for unknown links, served with `no-referrer` and `noindex`, and refused on the demo.
- An encrypted account cannot create public links (`409 encryption_enabled`). Its task pages carry an encrypted snapshot the server cannot read, and replies to them must be ciphertext.
- Public links can expire after 1 to 90 days, if the creator chooses.

**Verified by.**
- `TestPublicListRead`, `TestPublicTick`, `TestPublicLinkLimits`, `TestPublicLinkEncryptedCreator` (`internal/httpapi/publiclinks_test.go`).
- `TestTaskPageRights`, `TestTaskPageLifecycle`, `TestTaskPageLimits`, `TestTaskPageEncrypted` (`taskpages_test.go`).
- `TestPublicLinkLifecycle` (`internal/auth`).

**Not defended.** Anyone the link is forwarded to has the same access, until the link is revoked or expires.

### Request form visitor

Someone with a desk's form link, when the owner has turned service desks on (`desks.enabled`, off by default).

**Defended.**
- Reading anything but the form's public definition (name, fields, look) and, after sending, the request page of their own request with the replies meant for them.
- Writing anything but one new task in the form's project, with the fields the form maps, as the form's author; choosing its project, assignee or any field the form does not offer.
- Making the server mail an address that has not proved it can read mail there, or mail more than the limits allow.
- Exhausting the desk: per-address, per-form daily and confirmation limits, and pending files held under their own quota until confirmed.
- Serving active content: the logo is a PNG or JPEG re-encoded to PNG, found by form id and served with `nosniff` and `sandbox` only while the link is live; attachments follow [Attachments](#attachments).
- Using a revoked link, or learning whether a link existed.

**Mechanism.**
- The secret in the address is the credential (`public(...)` routes in `internal/httpapi/forms.go`, `form_logo.go`), stored hashed in `internal/auth/formlinks.go`, refused on the demo, rate limited for unknown links.
- A form's settings that grant anything (project, defaults, look, confirmation) are owner and admin fields in `internal/sync/scope.go`; an editor cannot repoint a form.
- Comments carry a visibility; the request page reads only public ones. Request mail goes only to an address confirmed through the mailed secret (`internal/auth/formpending.go`).
- Desks are refused for an account with end-to-end encryption, since the server must read requests.

**Verified by.**
- `TestFormSubmission`, `TestFormSubmissionRefusals`, `TestFormDefinitionShowsNoInternals`, `TestFormLinkManagement`, `TestEditorCannotRepointAForm`, `TestFormRateLimitAndConfirmation`, `TestFormGuessingLimitHoldsForRightGuesses`, `TestFormDailyCapHoldsUnderConcurrency`, `TestRequestPageShowsOnlyPublicComments`, `TestRequestMailNeedsTheProvenAddress`, `TestFormWithoutConfirmationMailsNoStranger`, `TestRequestFormsDeniedOnDemo`, `TestDeskRefusedWithEncryption`, `TestFormLogoRefusals`, `TestFormLogoGoneWithTheLink` (`internal/httpapi`).

**Not defended.** Anyone with the link can send requests within the limits, and can type someone else's name; without email confirmation the typed address is never mailed, but the request still arrives.

### API token holders

Tokens have one scope: `read`, `agent`, `full` or `admin`.

**Defended.**
- A `read` or `agent` token writing through REST or `/api/v1/sync`.
- A `full` token reaching credential and administration routes: second factor, passkeys, tokens, app passwords, user administration, SSO and secret-holding settings, the encryption key record.
- A token minting an `admin` token.
- A token holder starting the assistant (session only).

**Mechanism.**
- `middleware.go` refuses writes for scopes without full access, and counts `/api/v1/sync` as a write whatever the method (the route itself is `POST` only).
- `.credential()` routes accept only sessions and `admin` tokens.
- `admin` tokens are created only from a recently confirmed session.
- `agent` and `admin` are stored as a `read` scope plus a marker row. A server rolled back to an older version therefore treats them as read-only.
- Secrets are stored as SHA-256 hashes and shown once.

**Verified by.**
- `TestReadTokenRefusedOnWrites`, `TestLegacyTokensKeepFullAccess` (`internal/httpapi/tokens_scope_test.go`).
- `TestCredentialRoutesNeedAdminToken`, `TestAdminTokenOnlyFromFreshSession`, `TestPreScopeTokensAreFull` (`policy_test.go`).
- `TestAgentTokenRefusedOnRestWrites`, `TestAgentTokenDowngradeSafe` (`mcp_write_test.go`).
- `TestTurnRouteGuards` (assistant).
- `TestRouteMatrix` (every scope).

**Not defended.**
- A leaked `full` token reads and changes all of the account's data until revoked.
- Bearer tokens are never asked for a second factor or step-up.

### Stolen or unlocked device

**Defended.**
- A stolen session cannot quietly mint long-lived credentials (step-up).
- Signing out clears local data.
- **Sign out everywhere** ends every session and revokes every token and app password.
- A device whose session was revoked (sign out everywhere, the account deactivated or deleted) removes its local copy when it next contacts the server.
- A forged "revoked" answer wipes nothing.
- An encrypted account's locked device holds no key.
- The iPhone app's due token never leaves the phone in a backup, reads only the reminders due now, and stops working with the session that registered it.

**Mechanism.**
- `.recent()` routes need a password or code within 10 minutes (`mfa.go`, `FreshWindow`): new tokens, app passwords, passkeys, TOTP, SSO links, invitations, user administration, the key record.
- Sessions and remembered browsers are stored hashed and revocable.
- The account key is a non-extractable `CryptoKey`, forgotten on **Lock this device**.
- Revoked devices (`internal/auth/revoke.go`, `web/src/lib/revocation.ts`): `auth/status` gives each browser session a random wipe key, which the device keeps in its local database. Revoking a session keeps its hash and key for a year. `auth/status` answers that session's cookie with an HMAC-SHA256 under the key. The device wipes only when the HMAC matches the key it holds, with the same clear as signing out (the local database with the outbox and the stored key, the native shell's reminders, geofences, widget and biometric key, the HTTP cache). Device relay opt-ins of revoked sessions end and push subscriptions go with their session. A password change or reset only signs the other devices out.

**Verified by.**
- `TestReauthRequiredOnStaleSession` (`internal/httpapi/mfa_test.go`).
- `TestAddingCredentialsNeedsRecentSignIn`, `TestConfirmingTOTPDoesNotGrantFreshness`, `TestOIDCLinkNeedsRecentSignIn` (`credential_freshness_test.go`).
- `TestRouteMatrix` (stale session).
- `TestRelayEndsWithEncryptionAndOnLock` (`internal/relay`).
- `TestSecretsStoredOnlyAsHashes` (`internal/auth/secrets_at_rest_test.go`): session and API token secrets reach the database only as hashes.
- `TestRevokedDeviceGetsProof`, `TestRevokedDeviceOnDeactivation`, `TestPasswordChangeDoesNotWipe`, `TestRevokedDeviceEndsRelay` (`internal/httpapi/revoked_device_test.go`); `TestRevokedSessionsKeepTheirProof` (`internal/auth/revoke_test.go`).
- `web/src/app/revokedDevice.test.tsx`: the app opens on a revoked device, clears its tasks and outbox and shows the notice; a proof made with another key clears nothing. `scripts/e2e-revoked.mjs`: the same in Chromium with a change queued offline. `web/src/lib/revocation.test.ts`: the proof check.

**Not defended.**
- An unlocked device holds plaintext in IndexedDB. Anyone using it, malware or a browser extension with page access can read everything the account can.
- A revoked device removes its copy only when it next contacts the server. One that never connects again, or only after a year, keeps its local copy, and so does one whose session was ended by a password change or reset.
- Unsynced changes on a revoked device are lost.
- API tokens carry no wipe: the CLI, the vault, the Obsidian plugin and the browser extension keep what they hold after their token is revoked.

### Malicious server for an encrypted account

The person turned on end-to-end encryption and does not trust the server, its operator, its disk or its backups with their content.

**Defended.**
- The server reading encrypted content fields, the passphrase, the recovery key or the account key.
- Moving a ciphertext to another field, item or entity: it fails authentication.
- Turning encryption off on devices by "forgetting" the key record: devices pause sync instead of uploading plaintext.
- A project's scope is decided on the device; personal projects stay sealed until the person turns encryption off there.
- Serving a key record with a derivation weaker than the 600,000 PBKDF2 iterations the app writes, or one that would hang the device.
- Serving a `v2` ciphertext inside an operation with another timestamp than the one it was sealed for: devices, `ot vault` and the Obsidian plugin refuse it and keep their value, and Settings says how many items were kept.
- Serving changed or older web app files to an installed app: the app checks every update against a file list signed by a key it trusts, with every file's hash. **Report-only for now:** the app checks and records the result in Settings → About, but still installs an update that fails. Refusal is switched on in a later release ([Signed app code](signed-app.md)).

**Mechanism.**
- The signed file list `app-manifest.json` and its check in the service worker: `internal/websign`, `web/src/lib/appInstall.ts`, `web/src/sw.ts`. The worker writes the page's script policy from the signed build (`web/src/lib/pagePolicy.ts`).
- AES-256-GCM in the browser (`web/src/lib/crypto.ts`), with additional data binding each value to `entity\0id\0field`.
- The account key is wrapped with AES-KW under a PBKDF2-SHA-256 passphrase key (600,000 iterations) and an HKDF-derived recovery key. Devices, `ot` and the server accept the same range, 600,000 to 10,000,000 (`ACCEPTED_ITERATIONS` in `web/src/lib/crypto.ts`, `crypt.MinIterations`, `e2ee.MinIterations`).
- The content field list is generated from the op schema (`Content: true` in `internal/sync/ops.go`, `CONTENT_FIELDS`, `internal/e2ee/contentfields.go`).
- Turning encryption on rewrites existing content of every kind (`web/src/lib/e2eeSync.ts`).
- A missing key record locks devices instead (`web/src/lib/e2ee.ts`).
- Shared projects are refused while encryption is on.
- The device keeps the projects it has held as personal in a local list that every scope decision reads (`personalProjects`, `keepSealed` and `seedSealedProjects` in `web/src/lib/e2ee.ts`, used by `web/src/lib/e2eeSync.ts`, `web/src/lib/sync.ts` and `web/src/lib/attachments.ts`), bound to the account key by a sealed check value; only turning encryption off on the device clears it.

**Verified by.**
- Known-answer vectors shared by the web client, the server's checks and the CLI: `web/src/lib/e2ee.vectors.json`, read by `TestVectors` (`internal/e2ee/vectors_test.go`), `TestContentVectors` and `TestPassphraseAndRecoveryVectors` (`internal/e2ee/crypt/crypt_test.go`), and the "known-answer vectors" suite of `web/src/lib/crypto.test.ts`.
- Rewrite coverage: `web/src/lib/e2eeCoverage.test.ts` ("lists every entity kind that has content fields or content prefixes") fails when a content kind is missing from the job. It was added with the fix in 0.21.0 (#806); see [Known gaps and past issues](how-we-verify.md#known-gaps-and-past-issues).
- Key record handling: `web/src/lib/e2ee.test.ts` ("a 404 on refresh keeps encryption on and locks…", "refuses a key record with an iteration count outside the accepted range…"); `web/src/lib/crypto.test.ts` ("accepts the iteration range the server stores…") and `TestPassphraseAndRecoveryVectors` keep the device's and `ot`'s range equal to the server's.
- `TestGeneratedOpSchema` keeps the content list in step with the schema.
- Rollback (`e2ee-rollback`): the `contentV2` and `refusedV2` vectors of `web/src/lib/e2ee.vectors.json` (`TestVectors`, `TestStamp`, `TestV2Vectors`, `web/src/lib/cryptoV2.test.ts`); the server's stamp rule (`TestV2StampMustEqualTS`, `TestV2NeverClamped`, `TestCiphertextStampIsTimestamp`, `TestImportV2Stamp`, `TestStaleCiphertext`, `TestUndoSkipsEncryptedFields`); devices (`web/src/lib/e2eeRollback.test.ts`, `TestStoreRefusesOlderCiphertext`, `obsidian/src/vault/store.test.ts`, `TestKeyRecordHighWater`).
- `TestSharingRefusedForEncryptedAccount`, `TestNotificationsNeverShowCiphertext`.
- Personal projects stay sealed: `web/src/lib/personalStaysSealed.test.ts` (edits, files, batch boundaries, a new device and its catch-up, the re-write job, the re-send after a restore, shared projects, another account key and turning encryption off), `web/src/lib/importContent.test.ts` ("uploads the import content sealed").
- `TestServerDoesNotLinkCrypt`: the server binary never links the CLI's crypto.
- The signed file list (report-only for now): the shared vectors `internal/websign/testdata/manifest.vectors.json` (`TestVectors`, `web/src/lib/appCode.test.ts`), the worker's checks in `web/src/lib/appInstall.test.ts`, `TestServerDoesNotLinkSign` and `scripts/e2e-signed.mjs`; see [Signed app code](signed-app.md#tests).

**Not defended.**
- **Tampered JavaScript.** The server delivers the web app. A malicious server can change it and capture the passphrase or key on the next load. This is inherent to web-delivered end-to-end encryption. Installed apps now check every update against the release's signed file list, but **report-only mode is on**: the app checks and records, and still installs an update that fails. Refusal is switched on in a later release ([Signed app code](signed-app.md), [#970](https://github.com/OpenTodoApp/OpenTodo/issues/970)). Even then, in a browser a server can replace the service worker itself or clear the site's data and serve any code, and a first visit, or any visit before the app is installed, runs whatever the server sends.
- **Metadata.** Dates, priorities, structure, labels on tasks, counts, timing, device ids and ciphertext lengths are plaintext ([docs/e2ee.md](../e2ee.md)).
- **Rollback.** Apps still write `v1` ciphertext, whose additional data has no version, so the server can serve an older `v1` ciphertext of the same field. Every reader already understands `v2`, which binds a value to its operation's timestamp; a later release switches the writers and re-writes existing values ([#969](https://github.com/OpenTodoApp/OpenTodo/issues/969), OpenSpec change `e2ee-rollback`). Even then, a device that never held the newer value (a new device), a server that withholds the newest operations, and a server that shows different histories to different devices are not detected.
- **An older key record.** A device and `ot` notice a key record older than the one they use when it is served unchanged (for example after the server was restored from a backup): they keep their own, warn in Settings and offer to upload it again. A record's version and creation time are not authenticated, so a hostile server can serve an older one under current numbers; binding them to the account key is planned for the writer release.
- **The device relay.** While a device is opted in to the relay and unlocked, the server can ask it to decrypt any content value it holds, or to encrypt text of its choosing for any content field. It needs only the entity, id and field, which it knows.
  - The device checks that each field is a content field and enforces its own caps: 5,000 values an hour and 20,000 a day. With **Confirm changes first** on, it shows every encryption request before answering; with **Confirm reads first** on, every decryption request, with the values it would send.
  - Each request names the connector, the tool and the call's arguments, and the device shows them while it answers and in its recent requests (`relay-request-transparency`; `TestRelayRequestsNameTheCall`, `TestRequestCarriesTheCall`, `web/src/lib/relayCalls.test.ts`). That is the server's description: it makes a request the user did not cause visible, and refusable, but the device still cannot prove that an assistant made it.
  - So, while the relay is on, the server operator is trusted with content, within those caps. [docs/mcp.md](../mcp.md) and the threat model in [docs/e2ee.md](../e2ee.md) say to opt a device in only on a server you run or trust.
- **Weak passphrases.** PBKDF2 is not memory-hard, so the wrapped key can be attacked offline.
- **Plaintext from before.** Content written before encryption was turned on stays in older backups and in the op log until **Purge plaintext history**.

### Malicious import file

**Defended.**
- Path traversal out of an archive (zip-slip).
- Decompression bombs.
- An archive with huge numbers of entries.
- A SQLite file that computes values (generated columns, virtual tables) or holds oversized values.
- An import that links another account's attachment.
- Crashes on malformed input.

**Mechanism.** `internal/importer`:
- The upload is capped by `OPENTODO_IMPORT_MAX_MB` (default 20, at most 200) with `http.MaxBytesReader`.
- Archives are read in memory: at most 1,000 entries, an unpacked total of 10× the upload limit checked against declared and actual sizes, unsafe names refused, and nested ZIPs one level deep.
- SQLite imports go to a private temporary directory. They are opened read-only and immutable with `query_only`, a 1 MiB value limit, a 30-second context, and refusal of computing schemas.
- Attachments are stored by the import itself, refusing ids already owned elsewhere.
- CSV records are read one at a time: a field holds at most 1 MiB, a record 4 MiB and 1,000 fields. JSON is refused when nested deeper than 256 levels, checked by one scan before any profile decodes it (`limits.go`).
- Imports write ops through the sync service with device `import`.

**Verified by.**
- `TestArchiveTooManyEntries`, `TestArchiveOversizedExpansion`, `TestArchiveUnsafeName`.
- `TestThingsRefusesSchemaThatComputes`, `TestThingsRefusesOversizedValue`, `TestThingsOpenerRefusesOtherSQLite`.
- `TestCSVFieldOverLimitRefused`, `TestCSVRecordOverLimitRefused`, `TestCSVTooManyFieldsRefused`, `TestEveryCSVProfileChecksFields`, `TestJSONNestingOverLimitRefused`, `TestJSONNestingInArchiveRefused` (`internal/importer/limits_test.go`); `TestImportShapeLimits413` (`internal/httpapi`).
- `FuzzParse` (every import profile, seeded from `internal/importer/testdata`) and `FuzzReadArchive` (`internal/importer/fuzz_test.go`), and `FuzzBuildPlan` (the planner, `internal/importer/plan_fuzz_test.go`), run nightly by `scripts/fuzz.sh`.

**Not defended.**
- The CSV limits are checked once a record is read, so reading one record still costs memory up to its length, which the upload limit bounds. A file within every limit still costs memory up to the upload limit times a constant.
- Fuzzing reaches nested ZIPs and the SQLite profiles only rarely (byte mutation of a database file covers little).

### Malicious calendar, mail or issue server

**Defended.**
- A feed, issue host or calendar server making the OpenTodo server reach private or metadata addresses (SSRF), including through redirects or DNS rebinding.
- Unbounded responses and recurrence expansion.
- MIME bombs.
- Writes back to the remote: issues are never written to.

**Mechanism.**
- `internal/outbound`. Addresses are resolved, filtered and pinned. Loopback, private, link-local, CGNAT, ULA, multicast, NAT64 and 6to4 embeddings and metadata addresses are refused. With "allow private networks" on, metadata, link-local and `0.0.0.0/8` stay refused.
- Redirects are not followed, or followed at most 3 times with every hop re-checked. No environment proxy is used.
- Size and time limits:
  - calendar feeds: 32 MiB read as it arrives (one event at a time, at most 1 MiB and 5,000 content lines each, at most 4 MiB of events kept), 5,000 occurrences, an expansion work budget and 5 seconds;
  - issues: 2 MiB, 10 pages;
  - calendar sync: 4 MiB, 3 redirects, never to another site;
  - email: 10 MiB, MIME depth 12, 500 parts.

**Verified by.**
- `TestDenyListTable`, `TestDialerPinsCheckedAddress`, `TestRedirectsNotFollowed`, `TestClientIgnoresEnvironmentProxy`, `TestAllowPrivateKeepsMetadataDenied` (`internal/outbound/outbound_test.go`).
- `TestFollowRedirectsChecksEveryHop`; `FuzzAddressPolicy` and `FuzzValidateURL` (`internal/outbound/fuzz_test.go`).
- `TestExpandWorkBudget`, `TestExpandDeadline`, `FuzzParseAndExpand` (`internal/calfeed`).
- `TestRedirectRefusedWithoutSecondRequest`, `TestBodyTooLarge`, `TestPrivateHostRefusedUnlessAllowed` (`internal/issues`).
- `TestRedirectToAnotherSiteIsRefused`, `TestGraphRefusesRedirectsAndOtherHosts`, `FuzzParseMultistatus`, `FuzzGraphPage` (`internal/calsync`).
- `TestParseRejectsHugeMessage`, `FuzzParse`, `FuzzHTMLToMarkdown` (`internal/email`).

**Not defended.**
- Content from these sources is untrusted text. It reaches tasks and, through them, AI agents (see the next profile).
- A calendar server the user connected can change the events it serves.
- The SMTP and IMAP connections, the OIDC issuer and backup destinations are configured by the operator and do not go through `internal/outbound`'s deny list, so they may be on the operator's own network. This is accepted: only the operator sets these targets, and host mode refuses backup settings to tenants. Their HTTP clients still take no proxy from the environment, the OIDC client follows no redirect, and the backup client follows at most 3, each to the destination's own scheme and host (`outbound.OperatorTransport`, `outbound.SameHostRedirects`; `TestOperatorTransportIgnoresEnvironmentProxy`, `TestSameHostRedirects`, `TestBackupClientIgnoresEnvironmentProxy`, `TestBackupDestinationRedirectsStayOnHost`, `TestProviderClientIgnoresEnvironmentProxy`, `TestProviderClientFollowsNoRedirect`).
- The outbound dialer tries only the first allowed address of a name.

### Malicious or compromised push relay

**Defended.**
- Reading tasks, titles, reminder ids or accounts: none is sent.
- Asking a user's server as the iPhone: the relay never holds the due token, and the server keeps only its hash.
- Opening another site from a notification, or putting words into one: the app's notification extension builds the notification from the user's own server and uses nothing of the push, neither its text nor a link.
- Being contacted at all while the owner's switch is off.

**Mechanism.**
- Payloads carry no content. The extension asks the configured server with a due token kept in the Keychain (`ThisDeviceOnly`) together with the server's address, follows no redirect and gives up after 8 seconds (`mobile/ios/OpenTodo/DueReminders.swift`). The token can do two things: read that device's due reminders and remove its registration, which the app does when it drops the token.

**Verified by.**
- `TestWakeCarriesNoContent`, `TestRegistrationKeepsNoToken`, `TestRelayThroughOutbound` (`internal/push`); `TestNoRelayCallWhileOff`, `TestEnvOverrideNeverTurnsOn`, `TestDeliveryCheckNoProbeWhileOff` (`internal/httpapi`).
- iOS: `NotifyTests`, `ApplePushTests` (`mobile/ios/OpenTodoTests/ApplePushTests.swift`).

**Not defended.**
- A push without the flag that starts the extension shows as it was sent, under OpenTodo's name. Who holds the key at Apple can send one to every registered iPhone; the remedy is revoking the key.
- The relay learns a server's address, how many iPhones it wakes and when.
- It can stop delivering. The phone keeps its own schedule.

### Push relay abuser

**Defended.**
- Sending text, sounds or links through the relay.
- Waking an iPhone through its registration without its wake key.
- More than 3 refreshes and 4 reminders an hour, or 24 reminders a day, to one iPhone.

**Mechanism.**
- Fixed payloads, sealed handles, signed wakes, limits per iPhone and per address.

**Verified by.**
- `TestRelayPayloadsAreFixed`, `TestWakeNeedsSignature`, `TestForgedHandleLooksLikeBadSignature`, `TestHandleKeyIdInAAD`, `TestLimits` (`internal/pushrelay`).

**Not defended.**
- Someone who knows an iPhone's address at Apple can register it and send those limited wakes without content, or use up its hour.
- Someone with a server's database can do the same for its iPhones until their handles expire.
- A restart of the relay resets its limits.

### Malicious AI agent or prompt injection

The model behind an MCP client or the in-app assistant follows instructions hidden in data: task text, comments from other members, email-to-task bodies, imports, calendar items.

**Defended.**
- Writing without the owner's switch, the person's own switch and an `agent` token.
- More than 50 items per call, 30 calls a minute and 1,000 items a day per token, and 60 calls a minute and 2,000 items a day for all of one account's agent tokens together, for the item-writing tools.
- Permanent deletion.
- Trashing tasks the same token did not create.
- Touching sharing, members, tokens, settings or credentials.
- Turning on "Apply without asking" for a routine.
- The in-app assistant writing anything at all: it only proposes, and the person's device applies the confirmed part.

**Mechanism.**
- `internal/agenttools` is the one registry for MCP and the assistant. `Caller.WriteDenial` runs before any planning.
- Limits are in `limits.go`, kept across restarts by `internal/ratelimit` (`limits_store.go`). Text written by people is wrapped as `untrusted_text` with a notice.
- An `agent.write` audit event is recorded for every call and refusal.
- MCP accepts only bearer tokens, checks `Origin` when present and caps bodies at 1 MB.
- A person's own instructions for AI apps are read and changed only with a session or a `full` token, so an agent cannot leave instructions for the others. They follow the server's own text and change no gate; the audit log records a change without the text.
- The assistant loop (`internal/assistant`) is capped at 12 model rounds and 50 entities per proposal. It runs only for signed-in sessions and is refused for encrypted accounts.

**Verified by.**
- `TestPermissionGate`, `TestToolsListByPermission` (golden tool lists), `TestToolSurfaceIsClosed`, `TestLimiterPerMinuteAndPerDay`, `TestLimiterPerAccount`, `TestAgentBudgetSurvivesARestart` (`internal/ratelimit`), `TestWriteRatePerAccount` (`limits_account_test.go`), `TestWriteLimitPerCall`, `TestTrashOnlyOwnCreations`, `TestResultsMarkUntrustedText` (`internal/agenttools/agenttools_test.go`).
- `TestMcpCookieRejected401`, `TestMcpBadOrigin403`, `TestMcpBodyTooLarge413` (`internal/httpapi/mcp_test.go`).
- `TestWriteLimitsOverHTTP`, `TestAgentWriteAudited` (`mcp_write_test.go`).
- `TestInjectionCannotEscapeRegistry`, `TestLoopCapsChangeSetAt50`, `TestLoopRoundLimit` (`internal/assistant/loop_test.go`).
- `TestPromptInjectionNeedsConfirmation`.
- `TestInstructionsRouteRefusals`, `TestInstructionsPermitNothingAndStayOutOfTheAudit` (`internal/httpapi/mcp_instructions_test.go`).

**Not defended.**
- Within those limits, an injected instruction can make an agent with write access change, complete, move or comment on the person's tasks. The changes are undoable and labelled in history.
- A crash can forget the last second of agent calls. The limits are written to the database within a second and when the server stops.
- The routine tools let an agent create, enable and run routines. A routine's runs are bounded by the routine engine's own limits and step availability ([Routines](../routines.md)), not by the agent limits above.
- The in-app assistant sends what its read tools return to the model provider the person accepted (see the next profile).
- Whoever holds a person's session or `full` token can change the instructions their AI apps get. The settings page shows the text and the audit log the change.
- The instructions are stored in plain form, also for an encrypted account, and reach every AI app the person connects.

### Compromised AI provider

**Defended.**
- The provider learning credentials, email addresses or data the person cannot see.
- The provider's answer writing anything without the person's confirmation.
- The server connecting to a member-chosen URL: members pick one of three built-in hosts, never a URL.
- Provider keys leaving the server.

**Mechanism.**
- The assistant sends only the conversation, a fixed system prompt and read-tool results.
- Write tools only plan.
- Keys live in `<data>/secrets/assistant.json` (0600) and redact themselves in JSON, `slog` and `%v`.
- An owner-entered compatible base URL goes through `internal/outbound`.
- Answers are rendered with the in-house Markdown renderer (raw HTML stays text).

**Verified by.**
- `TestAssistantSecretsNeverSerialised` (`internal/assistant/store_test.go`), `TestRouteNeverPrintsKey`.
- `TestAssistantPrivateEndpointRefused` (`internal/assistant/providers_test.go`).
- `TestNoProviderTrafficWhenDisabled`.
- `web/src/lib/markdown.test.ts` ("script tag is text", "refuses dangerous link targets").

**Not defended.**
- A compromised provider sees everything the read tools returned during a turn.
- It can propose misleading changes. The person reviews them, and an optional per-device auto-apply covers at most 3 existing tasks.
- The client for the three built-in providers honours proxy environment variables (fixed hosts only).

### Another tenant in host mode

**Defended.**
- Reading or writing another tenant's data.
- Using one tenant's session on another's host name.
- Reaching the operator's private network through webhooks, channels, calendar feeds, issue hosts, calendar sync, speech to text or the map proxy.
- Changing operator-owned settings.
- Exhausting another tenant's request, storage, operation or member limits.
- Multiplying the assistant's load on the operator's provider keys by opening more tenants.

**Mechanism.**
- Each tenant is opened from its own data directory (`<root>/tenants/<name>`) with its own database, lock, services and HTTP server (`internal/host`, `internal/tenant`).
- Routing takes exactly one label in front of the host name.
- On a hosted tenant, the private-network switch is forced off, which also covers speech to text, channels, issues, calendar feeds and calendar sync. The map proxy is public-only.
- `hostGuard` (`internal/httpapi/hosted.go`) refuses operator-owned settings: SMTP, OIDC, backups, MCP and assistant switches, webhook network policy and attachment limits. Email to task is off.
- Limits are counted per tenant and per client address.
- The assistant's limit of 8 running turns is one `assistant.Slots` that the host hands to every tenant (`services.Hosted.AssistantSlots`).
- The operator interface is on its own listener with a hashed bearer token.

**Verified by.**
- `TestRouting` (`internal/host/host_test.go`): another tenant's cookie gets 401. `TestAPITokenStaysWithItsTenant`: so does another tenant's API token.
- `TestTwoTenantsNeverCross` (`internal/tenant/tenant_test.go`): sessions, sync, notifications and push keys.
- `TestOperatorSettingsStayWithTheHost`.
- `TestMapProxyPrivateTargets`.
- `TestHostTurnsPrivateMarksFailed` (`internal/webhook/worker_test.go`).
- `TestStorageLimit`, `TestRequestLimitPerClient`, `TestOperationLimits`, `TestMemberLimit` (`internal/host/limits_test.go`).
- `TestOperatorNeedsToken`.
- `TestAssistantConcurrencyIsHostWide` (`internal/host`), `TestSharedSlotsAcrossServices` (`internal/assistant`).

**Not defended.**
- Tenants share one process, so one tenant's load affects the others' latency. Limits bound this but do not isolate CPU or memory. Isolation is planned after 1.0 ([#968](https://github.com/OpenTodoApp/OpenTodo/issues/968)).
- The host's per-client request limit lives in the host's memory and starts again when the host restarts. Each tenant's own rate limits and agent limits are kept in its database.

### Demo visitor

**Defended.**
- Reaching another visitor's sandbox.
- Creating sandboxes at scale.
- Using routes that make outbound requests or touch credentials, settings, members or bulk writes.
- Writing without bound.

**Mechanism.**
- `internal/demo` creates sandboxes from a single-use, HMAC-signed, 10-minute token on a same-origin request. Limits:
  - 5 sandboxes per address an hour, IPv6 grouped per `/48`;
  - a live cap with eviction;
  - 600 ops an hour and 5,000 in total;
  - 2 MB of values, with values capped at 4 KB (32 KB for notes);
  - a database size guard and the nightly reset.
- The deny list (`internal/httpapi/demo.go`) runs before routing and matches every `.demoDenied()` route.

**Verified by.**
- `TestDemoDenyListMatchesPolicy` (`policy_test.go`), which probes method-less routes and rules with every HTTP and WebDAV method.
- `TestSandboxTokenSingleUse`, `TestSandboxCreationLimits`, `TestSandboxLimitGroupsIPv6Sites`, `TestSandboxIsolation`, `TestSandboxWriteBudget`, `TestDemoRestrictedRoutes`, `TestDemoRefusesAgentAccess` (`internal/httpapi/demo_test.go`).
- `TestCreationTokenRules`, `TestNightlyResetDeletesAllSandboxes` (`internal/demo/demo_test.go`).

**Not defended.**
- A demo is public, so anything typed into it may be seen by its operator until the reset.

### Compromised maintainer account or repository

Someone takes over a GitHub account with write access to the repository, or the maintainer's own account, and tries to ship their code to everyone who installs or updates OpenTodo.

**Defended.**
- Publishing from write access alone: release tags are created only by organization owners, and every job that reads a signing key or publishes to a store waits for a person to approve it in a protected environment.
- Releasing a commit that never reached `main`.
- Using a cache another run wrote to change a release build.
- Quietly giving a workflow a new secret, environment, write permission or a trigger that runs untrusted code with secrets.
- Switching signed web app refusal back off once a release turned it on.

**Mechanism.**
- The `release tags` ruleset and the protected environments `web-signing`, `signing`, `release` and `promote` ([RELEASING.md](../../RELEASING.md)).
- `scripts/release/check-tag-origin.sh`, first in `web-sign` and `android-sign`; every publishing job waits on them.
- No cache on release tags, and `npm ci --ignore-scripts` for the shipped web build ([Release pipeline](#release-pipeline)).
- The trust list in `scripts/repo-checks.test.mjs` and zizmor in the `checks` job.
- A signed web app list that says `refuse: true` keeps every device that installed it refusing unsigned updates ([Signed app code](signed-app.md)).

**Verified by.**
- `scripts/repo-checks.test.mjs`: "workflows hold only the listed secrets, environments and write permissions", "no workflow runs on pull_request_target…", "the signing jobs refuse a tag that is not on main", "release builds use no cache another run wrote…", "signed web app refusal, once on, stays on".
- `scripts/release/check-tag-origin.test.mjs`; `make workflow-lint`.

**Not defended.**
- Whoever controls the maintainer's account can approve the environments: the signatures and attestations then prove which workflow built a release, not that the maintainer meant to publish it. Hardware keys on that account are the control. Google Play production and the App Store keep their own human gate (promotion in the Play Console, Apple's review).
- Code merged to `main` publishes the `main` and `latest` images without an approval. The `stable` tag and version tags move only with a release.
- Until signed web app refusal is on, a changed web app reaches installed apps and is only recorded.

## Components in the review scope

Each item of the [review scope](review-scope.md) has a section here: where the code is, and which profiles above cover it.

### Authentication and sessions

- **Code:** `internal/auth`, `internal/webauthn`, `internal/oidc`, `internal/httpapi/auth_handlers.go`, `mfa.go`, `middleware.go`, `clientip.go`, `accountlock.go`.
- **Covered in:** [Anonymous internet user](#anonymous-internet-user) and [Stolen or unlocked device](#stolen-or-unlocked-device).
- **Further tests:**
  - TOTP: `TestTOTPReplayRefused`, `TestRecoveryCodesSingleUseAndRegenerate`.
  - Passkeys: `TestVerifyAssertionRejectsMismatches`, `TestCOSEKeyOffCurveRefused`, and the five `internal/webauthn` fuzz targets.
  - Single sign-on: `TestVerifyIDTokenVectors`, which refuses `alg: none`, HS256 key confusion, the wrong issuer, audience, `azp`, expiry and nonce; `FuzzVerifyIDToken`.
- **App sign-in:** the OpenTodo app signs in through this same sign-in in the system browser; see [App sign-in](#app-sign-in).

### Token scopes

- **Code:** `internal/auth` (scope side tables `api_token_scopes`, `api_token_agent`, `api_token_admin`, `api_token_app`) and `internal/httpapi/middleware.go`.
- The `app` scope of the OpenTodo app's access tokens acts as `full`, so the credential and administration routes refuse it. `TestAppScopeIsFullOverTheRouteTable` checks every route of the table.
- **Covered in:** [API token holders](#api-token-holders).

### Route policy wrapper

- **Code:** `internal/httpapi/policy.go`, `internal/httpapi/httpx/policy.go`, `demo.go`, `hosted.go`.
- **How it works:** a route without a policy panics at start-up.
- **Tests:**
  - `TestEveryRouteDeclaresAPolicy` parses every source file of `internal/httpapi` and its route packages, and fails on a direct `Handle` call.
  - `TestSecurityRoutePolicies` pins the security-relevant policies.
  - `TestRouteMatrix` exercises every route.
  - `TestDemoDenyListMatchesPolicy` keeps the demo list in step.
- The source scan also covers the route packages `davroutes`, `maproutes` and `speech`, and any later package under `internal/httpapi/`. `httpx` is the exception, because it defines the router.

### Sync scopes and membership

- **Code:** `internal/sync` (`scope.go`, `members.go`, `idhome.go`, `grants.go`, `apply.go`).
- **Covered in:** [Signed-in member of a shared project](#signed-in-member-of-a-shared-project) and [Viewer of a shared project](#viewer-of-a-shared-project).
- **Convergence:** [How we verify security](how-we-verify.md#architecture-and-the-op-log-sync).

### End-to-end encryption

- **Code:** `web/src/lib/crypto.ts`, `e2ee.ts`, `e2eeSync.ts`, `e2eeEnvelope.ts`, `relay.ts`; `internal/e2ee`; `internal/relay`.
- **Covered in:** [Malicious server for an encrypted account](#malicious-server-for-an-encrypted-account).
- **Relay tests:** `TestRelayEndToEndNoPlaintextLeft`, `TestRelayAnswerFromAnotherSession`, `TestStreamCryptoVectors`, and `relay.test.ts` ("refuses fields that are not content and requests that are too big").

### CalDAV

- **Code:** `internal/caldav` and `internal/httpapi/davroutes`.
- **Controls:**
  - App passwords only, and `/api/v1` refuses them.
  - Writes go through `ApplyStrict` with device `caldav:<app-password-id>`, so sharing rules apply.
  - Refused for encrypted accounts.
  - A report answers each task or card once, with each property once, however often the request repeats them, so a small request cannot make an answer that fills the server's memory.
- **Tests:** `TestDavAnswersEachResourceOnce`, `TestAppPasswordIsNotAnAPIToken`, `TestDavRejectsAccountPasswordAndTokens`, `TestDavRateLimit`, `TestCaldavRefusedForEncryptedAccount`, `FuzzParseXML`, `FuzzParseICal`.

### MCP and the agent write gate

- **Code:** `internal/mcp`, `internal/agenttools`, `internal/httpapi/mcp.go`, `internal/mcpoauth`, `internal/httpapi/mcp_oauth.go`.
- **Covered in:** [Malicious AI agent or prompt injection](#malicious-ai-agent-or-prompt-injection).
- **OAuth for MCP:**
  - Dynamic registration is allowed only for the redirect addresses of the known connector platforms (Gemini, ChatGPT, Claude; `mcpoauth.Platforms`), all of one platform, or for RFC 8252 §7.3 loopback redirects (`http://127.0.0.1` or `http://[::1]`, any port, exact host, path and query), all loopback (OpenSpec `mcp-oauth-connector-redirects`, `mcp-oauth-loopback-redirects`). Only those providers' own hosts or the person's own computer can receive a code; `http://localhost`, non-loopback `http`, `https` loopback and mixed requests are refused. An owner can add a custom address only as an exact `https` address; a stored address matches more than itself only when it is a platform's own prefix followed by exactly one segment, or a loopback redirect matched with the port ignored.
  - Loopback clients are public clients with no secret; PKCE S256 is required at authorize and exchange, and the token and revocation endpoints take `client_id` alone for them. The consent screen names a self-registered loopback client **Local app on this computer**, never a connector platform, and quotes any different claimed name; Connected apps and the `MCP:` token use the same local name.
  - Consent is required, with PKCE S256 and single-use codes.
  - Refresh tokens rotate on every refresh. A refresh token that was already exchanged revokes the whole grant and records `mcp_oauth.refresh_reused` (OpenSpec `mcp-oauth-refresh-rotation`).
  - Tests: `TestMCPOAuthAuthorizeNeedsConsent`, `TestMCPOAuthDynamicRegistrationIsGoogleOnly`, `TestMCPOAuthDynamicRegistrationPlatforms`, `TestMCPOAuthCustomRedirect`, `TestLookAlikeRedirectsAreRefused`, `TestMCPOAuthRevokeIsScopedToTheClient`, `TestMCPOAuthRefreshRotates`, `TestMCPOAuthRefreshReuseRevokesTheGrant`, `TestMCPOAuthRefreshReuseNeedsTheClient`, `TestMCPOAuthConcurrentRotatingRefreshRevokes`, `TestValidLoopbackRedirect`, `TestLoopbackRedirectPortAgnosticMatching`, `TestLoopbackClientIsPublic`, `TestMCPOAuthLoopbackRegistrationAndFlow`, `TestMCPOAuthLoopbackRejectsNonLoopbackHTTP`, `TestMCPOAuthLoopbackRedirectMatching`, `TestMCPOAuthLoopbackConsentCannotImpersonatePlatform`.
  - **Not defended:** a client registered only for Google's connector addresses (the Gemini preset and every dynamic client) keeps one refresh token, because Google's guide for connected apps requires the same token back on a refresh. It lasts 180 days from the last refresh, and deleting the client or revoking the grant stops it (`TestMCPOAuthGoogleClientKeepsItsRefreshToken`).

### App sign-in

- **Code:** `internal/mcpoauth/app.go`, `internal/httpapi/app_sign_in.go`, `internal/auth/appsessions.go`, `web/src/app/AppSignIn.tsx` (OpenSpec `app-sign-in`).
- **How it works:** the OpenTodo app opens `/app/sign-in` in the system's authentication sheet. The server's own sign-in runs in it, then a confirmation; Confirm is a same-origin POST from a session, never a token, so a link alone grants nothing. The server then redirects to `opentodo://signed-in` with a code, and the app exchanges the code and its PKCE verifier at `POST /api/v1/app/token`.
- **Controls:**
  - **PKCE (S256 only).** The code is bound to the challenge and the `state`, single-use, and valid for 60 seconds. The first exchange attempt uses it up, right or wrong, so a code tried without the verifier is gone for everyone.
  - **Scheme interception.** Another app on the device can register `opentodo://` and receive the redirect. It gets only the code, and without the verifier, which never leaves the app, the code is useless ([RFC 8252 §8.1](https://www.rfc-editor.org/rfc/rfc8252#section-8.1)). The `state` lets the app refuse an answer to a request it did not make.
  - **Rotation and reuse.** Every refresh returns a new refresh token and retires the old one. A retired token presented again revokes the whole grant and its access token, and records `mcp_oauth.refresh_reused` ([RFC 6819 §5.2.2.3](https://www.rfc-editor.org/rfc/rfc6819#section-5.2.2.3)). Access tokens last one hour. Codes and refresh tokens are stored as SHA-256 hashes only.
  - **Ending it.** Revoking the app in the sessions list, signing out in the app, Sign out everywhere, a password change or reset and deactivation delete the grant and its access token in the same transaction, so the next request gets 401.
  - The token route is rate limited (20 a minute per address) and refused on a demo instance. The built-in client `opentodo-app` has no secret and no redirect address, so the MCP endpoints never accept it.
- **Tests:** `TestAppSignInInterceptedCode`, `TestAppTokenErrors`, `TestAppRefreshRotationAndReuse`, `TestAppSignInWithoutSession`, `TestAppSessionsListAndRevoke`, `TestAppSignOutEverywhere`, `TestAppPasswordChange`, `TestAppDeactivation`, `TestAppScopeIsFullOverTheRouteTable`, `TestAppClientIsNotAnMCPClient`, `TestAppCode`, `TestAppGrantRotation`.
- **Not defended:**
  - A malicious app on the person's device can start a sign-in of its own, with its own verifier, and receive the code if the person confirms it. A custom scheme cannot prove which app it belongs to, and a self-hosted server cannot give the app a claimed `https` address ([RFC 8252 §8.6](https://www.rfc-editor.org/rfc/rfc8252#section-8.6)). The confirmation names the device and asks to confirm only a sign-in the person just started; the grant then shows in the sessions list, where it can be revoked.
  - The device name in the confirmation is what the app sent. It is shown as plain text, at most 100 bytes.
  - A device that is unlocked and in someone else's hands keeps the app's tokens until the app is revoked in the sessions list; see [Stolen or unlocked device](#stolen-or-unlocked-device).

### Device sign-in

- **Code:** `internal/mcpoauth/device.go`, `internal/httpapi/device_sign_in.go`, `internal/httpapi/device_pending.go`, `internal/auth/appsessions.go`, and in the web app `web/src/app/DeviceSignIn.tsx` and `web/src/app/oauthReturn.ts` (OpenSpec `device-sign-in`).
- **How it works:** a device without a keyboard starts a sign-in at `POST /api/v1/device/sign-in` and shows a link and a user code; a person opens the link on their phone, signs in if needed, compares the code and answers a confirmation. The device polls `POST /api/v1/device/token` and collects an access token (one hour) and a rotating refresh token ([RFC 8628](https://www.rfc-editor.org/rfc/rfc8628)).
- **Public routes:** the three a device calls need no session and no API token, because a device has neither before it is signed in, and afterwards its device code or refresh token is the credential. They send no CORS headers, and per address (an IPv6 address by its /64) each has its limit:
  - `POST /api/v1/device/sign-in`: 10 a minute and 20 pending sign-ins, 500 pending on the server.
  - `POST /api/v1/device/token`: 120 polls and refreshes a minute; a device that polls early gets `slow_down`, up to 60 seconds.
  - `POST /api/v1/device/sign-out`: 10 a minute in a window of its own, and the same 204 for an unknown token as for a valid one.
- **Controls:**
  - **The link grants nothing.** Looking up, approving and cancelling a user code need a browser session, never a token, and the answer is a same-origin POST. Approving also needs a session confirmed within the last ten minutes, as creating an API token does; cancelling does not. The person compares the user code with the one on the device. The name is the device's claim: plain text, at most 100 bytes, without control and format characters.
  - **Codes.** The device code has 256 random bits and is kept only as a SHA-256 hash; the user code has 8 consonants (about 34 bits). Pending sign-ins live ten minutes in memory (an approval can be collected for two minutes more), and a new one never removes a pending one. One poll at a time gets tokens, always of the same grant.
  - **Guessing.** Wrong user codes are limited to 10 in 15 minutes per account and 20 a minute per address, over looking up, approving and cancelling together, and a correct code is refused too while the limit holds.
  - **Access.** A device gets `read` or `full`, never `admin` or `agent`, so a `full` device is refused on the credential routes like a `full` token. The person can give less than it asked for, in access and in workspaces, never more. The workspaces it names are checked for form only, and the lookup names only those the person is in, so neither tells a device which ones exist. The grants have tables of their own, so a downgraded server does not read a limited grant as unlimited.
  - **Rotation and reuse, ending it.** As for [App sign-in](#app-sign-in), a retired refresh token revokes the grant, and Sign out everywhere, a password change or reset and deactivation delete the grants and their access tokens. One difference (OpenSpec `device-lost-answer`): until the new access token is first used or the new refresh token is exchanged, and for five minutes at most, the retired refresh token gets another pair of the same grant and the pair before it stops working. The same holds for the device code after the first collection; it never brings back a grant that was ended. A grant and its access token always go in one transaction, and a sign-out that failed is answered with an error. A device ends its own grant with its refresh token, also with one it already exchanged.
  - **Approved, not yet collected.** The approval lives in memory, so the same four endings add one to an ending counter per account (`device_sign_in_ended`); the grant is created only while the counter has the value the approval kept, and the poll gets `access_denied` otherwise.
  - **Demo.** All seven routes are in the demo deny list, the public ones included.
  - **Audit.** `mcp_oauth.granted`, `mcp_oauth.revoked` and `mcp_oauth.refresh_reused` with `oauth_client_id` `opentodo-device`, the device's name and, on approval, the number of workspaces, never a code or token.
- **Tests:** `TestDeviceSignInByScanning`, `TestDevicePageWithoutSession`, `TestDeviceTokenErrors`, `TestDeviceStartScopes`, `TestDeviceStartWorkspaces`, `TestDeviceTypedCode`, `TestDeviceGuessingCodes`, `TestDeviceGuessingCodesPerAddress`, `TestDeviceWrongCodesCountTogether`, `TestDeviceApprovalNeedsASession`, `TestDeviceApproveNeedsARecentSession`, `TestDeviceApprovalAndTheSecondFactor`, `TestDeviceCancelAndFirstAnswerDecides`, `TestDeviceAuditEvents`, `TestDeviceNameIsCleaned`, `TestDeviceNameLengthAndMissing`, `TestDeviceAsksForAWorkspace`, `TestDeviceNarrowingAndWideningWorkspaces`, `TestDeviceRequestPartlyThePersons`, `TestDeviceRequestNoneOfThePersons`, `TestDeviceNarrowingAndWideningTheScope`, `TestDeviceScopeIsAnOrdinaryTokenScope`, `TestDeviceOnAnEncryptedAccount`, `TestDeviceRefreshRotationAndReuse`, `TestDeviceRefreshRaces`, `TestDeviceConcurrentPolls`, `TestLostAnswerToARefresh`, `TestLostAnswerToARequestTheDeviceLeft`, `TestLostAnswerToTheFirstPoll`, `TestLostAnswerKeepsTheLimits`, `TestLostAnswerCopiedRefreshToken`, `TestLostAnswerEnds`, `TestLostAnswerDeviceCode`, `TestLostAnswerWithoutAnAccessToken`, `TestLostAnswerWithoutASuccessor`, `TestLostAnswerSignOut`, `TestLostAnswerParallelRefreshes`, `TestDeviceCollectedLeavesTheBounds`, `TestDeviceRateLimits`, `TestDeviceTooManyPendingKeepsThem`, `TestDeviceSignInDemoDenied`, `TestDeviceSessionsListAndRevoke`, `TestDeviceSignOut`, `TestDeviceSignOutAfterALostAnswer`, `TestDeviceSignOutLimit`, `TestDeviceSignOutFailing`, `TestDeviceSignOutOutlivesTheClient`, `TestDeviceRefreshThatCannotDropTheOldToken`, `TestDeviceSignOutEverywhere`, `TestDevicePasswordChange`, `TestDeviceDeactivation`, `TestDeviceApprovalNotCollectedEndings`, `TestDeviceEndingWhileCollecting`, `TestDeviceEndingWhileRefreshing`, `TestDeviceGrantRefusedAfterAnEnding`, `TestCORSOtherRoutesUntouched`.
- **Not defended:**
  - A person who approves a device a stranger started, for example from a link the stranger sent ([RFC 8628 §5.4](https://www.rfc-editor.org/rfc/rfc8628#section-5.4)), hands that stranger the access. Comparing the code and the recent-session check reduce the risk, and the device shows in the sessions list, where it can be signed out.
  - Without TLS the device code, the access token and the refresh token cross the network in clear text, so whoever can read that traffic can take over the device's access. Session cookies and API tokens have the same exposure there.
  - Whoever holds the 500 pending sign-ins, about 25 addresses (one line with an IPv6 prefix shorter than /64 has enough), keeps everyone else from starting one. Signed-in devices and every other way to sign in keep working. A client that connects from an address the server trusts as a proxy, by default any private one, can write its own `X-Forwarded-For` (see the open change `client-ip-trust`).
  - Refreshes share the 120 a minute of their address with polls that need no credential. Someone behind the same address (a shared connection, or a proxy that does not pass the client's address on) can use them up, and the devices there lose access once their access token expires, until it stops.
  - Without `OPENTODO_BASE_URL` the link is built from the address the device called; a forged `Host` only affects the caller.
  - On an end-to-end encrypted account a device without a workspace limit can read the encrypted key record, as an API token can, so whoever holds its token can try passphrases offline.
  - A stolen display keeps its access until it is signed out in Settings. A `read` scope or a workspace limit keeps that small.
  - A device that loses the answer to a refresh and never comes back: for five minutes a copy of its old refresh token gets a pair, and nobody notices. If the device does come back, its next refresh ends the grant for both or replaces the copy's pair (`TestLostAnswerCopiedRefreshToken`).

### Assistant tool loop

- **Code:** `internal/assistant` and `internal/httpapi/assistant.go`.
- **Covered in:** [Malicious AI agent or prompt injection](#malicious-ai-agent-or-prompt-injection) and [Compromised AI provider](#compromised-ai-provider).

### Outbound request policy

- **Code:** `internal/outbound`; callers `internal/webhook`, `channels`, `calfeed`, `issues`, `calsync`, `stt`, `assistant`, `maps`, and the OIDC avatar fetch.
- **Covered in:** [Malicious calendar, mail or issue server](#malicious-calendar-mail-or-issue-server) and [Another tenant in host mode](#another-tenant-in-host-mode).

### Importer parsers

- **Code:** `internal/importer` (ZIP, CSV, JSON, SQLite profiles) and `internal/backup/restore.go` for archives.
- **Covered in:** [Malicious import file](#malicious-import-file).
- **Backup restore:**
  - The manifest is read first.
  - Every entry must have exactly its listed size and SHA-256.
  - Names come from an allow-list, and free space is checked before anything is extracted.
  - Tests: `TestStageRejectsEntryLargerThanManifest`, `TestRestoreTamperedArchiveFails`.

### Attachments

- **Code:** `internal/blobs` and `internal/httpapi/attachments.go`.
- **Controls:**
  - Ids are `[A-Za-z0-9-]{1,64}`. Writes are streamed with size and SHA-256 checked, and files are immutable.
  - Quota holds cover parallel uploads and restores from the Trash.
  - Downloads carry `Content-Security-Policy: default-src 'none'; sandbox` and `nosniff`. Only images, PDF, plain text, audio and video are inline, never for encrypted files. SVG and HTML are always downloads.
- **Tests:** `TestBadIDRefused`, `TestMismatchLeavesNoFile`, `TestAttachmentDangerousTypesAreDownloads`, `TestEncryptedAttachmentServedAsOctetStream`, `TestAttachmentQuotaRestoreRacesUpload`.

### Public links and task pages

- **Covered in:** [Task page and public link guest](#task-page-and-public-link-guest).
- **Calendar feeds:** `GET /feeds/{secret}/tasks.ics` uses the same model, with a secret in the address.
- **Request forms:** covered in [Request form visitor](#request-form-visitor).

### Host mode isolation

- **Covered in:** [Another tenant in host mode](#another-tenant-in-host-mode).

### Demo mode

- **Covered in:** [Demo visitor](#demo-visitor).

### Web client

- **Code:** `web/src`, the service worker `web/src/sw.ts` and `web/src/push-sw.js`.
- **Controls:**
  - Markdown is rendered by an in-house renderer to React elements. Raw HTML stays text, and only `http(s)` and `mailto` links are rendered (`web/src/lib/markdown.test.ts`).
  - Links from encrypted data open only `http(s)`.
  - The share target stores only same-origin or share-sheet requests up to 100 MB, identified by `Sec-Fetch-Site`. A request without the header is not stored, and the capture screen says why (`shareRequestVerdict`, `web/src/lib/shareInbox.test.ts`).
  - Signing out empties the app's caches, and so does a revoked session once the server proves the revocation with the device's wipe key (`web/src/lib/revocation.ts`).
  - Strict CSP: `script-src 'self'` and `frame-ancestors 'none'` (`cspBase`), `X-Frame-Options: DENY`. Pages the service worker serves get the policy of the signed build (`web/src/lib/pagePolicy.ts`, equal to `cspBase` by a shared fixture), with only the assistant's `connect-src` origins taken from the server.
  - The service worker installs and serves the app from the signed file list (signed-web-app, report-only for now) and never loads a script, worker or stylesheet from the server's own addresses (`/api/` and the other data paths). Its trust record survives signing out and the revoked-device wipe.
- **Tests:** `TestSecurityHeaders` (`internal/httpapi/security_headers_test.go`) pins `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, the page policy's `default-src`, `script-src`, `frame-ancestors`, `base-uri` and `form-action`, and `no-transform` on the app's files. `TestCSPFixture` and `web/src/lib/pagePolicy.test.ts` keep the worker's policy equal to the server's; `web/src/lib/appInstall.test.ts` covers the worker's checks.

### Android and iOS bridges

- **Code:** `web/src/lib/shell.ts`, `mobile/android/app/src/main/java/app/opentodo/Bridge.kt`, `mobile/ios/OpenTodo/Bridge.swift`.
- **Controls:**
  - The bridge is exposed to the configured server's origin only: Android's `addWebMessageListener` with that origin as its only rule and a main-frame check, and iOS's message handler checking the frame's security origin.
  - Navigation leaves the server only inside a sign-in flow.
  - The microphone is granted to that origin only.
- **Tests:**
  - Android: `BridgeFixtureTest`, `SignInFlowTest`, `WebMicrophoneTest` (`mobile/android/app/src/test/java/app/opentodo/`).
  - iOS: `BridgeTests` (`mobile/ios/OpenTodoTests/ShellDataTests.swift`). `testMessagesAreAnsweredOnlyFromTheConfiguredOrigin` checks the message handler's origin decision (`Bridge.accepts`): the main frame of the configured origin only, by scheme, host and port. `testScriptIsGuardedByOriginAndAdvertisesTheContract` checks the page script's guard. These run in CI on every iOS change (the `iOS (build and test)` job, `make ios`).
- **Gap:** the iOS test checks the origin decision on the parts WebKit reports, not a real `WKWebView` loading another origin.
- **Network:** the Android app trusts the system's and the user's certificate authorities, so a server with a private CA works; the platform allows plain http, and the app limits it to local addresses (`SignInFlow.secureEnough`).

### Container image

- **Code:** `Dockerfile` and `.github/workflows/ci.yml`.
- **Controls:**
  - A distroless static base pinned by digest, with no shell, running as `nonroot`.
  - Multipath TCP off (`godebug multipathtcp=0`, pinned by a test).
  - The image is scanned for known vulnerabilities before it is pushed (a critical one with a fix stops the release) and smoke-tested.
  - Signed with cosign (keyless), with an SBOM and build provenance; release files carry provenance attestations.
- **Checks in `scripts/repo-checks.test.mjs`:** "base and job images are pinned by digest", "the image under test is the one built in the run, scanned and smoke-tested", "published artefacts are signed and attested, with OIDC only where needed".

### Release pipeline

- **Code:** `.github/workflows/ci.yml`, `packages.yml`, `ios-testflight.yml`, `scripts/release/`, `internal/websign`.
- **Controls:**
  - Release tags only from organization owners; signing and publishing jobs in protected environments.
  - The tag's commit must be on `main` before a key is read.
  - Release builds use no dependency or image cache, and the shipped web app installs without package scripts.
  - Each workflow's secrets, environments and write permissions are listed in the repository checks; zizmor fails CI on a high finding.
  - GitHub App tokens of the package managers ask for `contents: write` only.
- **Covered in:** [Compromised maintainer account or repository](#compromised-maintainer-account-or-repository).

### Push relay

- **Code:** `cmd/opentodo-push-relay`, `internal/pushrelay`, `internal/push/apple.go`, `mobile/ios/OpenTodoNotify` ([protocol](../../internal/pushrelay/PROTOCOL.md)).
- **Controls:**
  - It stores nothing: what it needs to wake a device is sealed into a handle (XChaCha20-Poly1305) only the relay can open, valid for 30 days.
  - A wake needs a signature with the device's wake key; payloads carry no content and are built from the kind alone.
  - It sends only to Apple's push hosts.
  - A phone over its limit, an unreachable Apple or invented tokens do not use up what other phones need.
- **Not defended.** Someone who knows a phone's APNs token can use up its alerts for the hour. The phone's own schedule still rings.
- **Tests:** `TestOnlyAPNsHosts`, `TestProtocolDoc`, `TestCappedPhoneLeavesTheInstanceFree`, `TestInventedTokensDoNotFillTheCounters`, `TestFailedPushesAreNotCounted` and the handle, limit and isolation tests in `internal/pushrelay`.

### Audit log

- **Code:** `internal/audit` (`chain.go`, `prune.go`), migration `0060_audit_chain.sql`, `GET /api/v1/audit/verify` and `ot audit verify`.
- **Defended.** Changing an event, or removing or moving one from the middle of the log, after it was recorded, by anyone who can write the database file but does not rewrite every later hash. Detected, not prevented.
- **Mechanism.**
  - Each event stores `SHA-256(previous hash, "\n", canonical form)`. The canonical form is a JSON array of the format version, id, time, name, outcome, actor, target, user agent and the stored details. The client address is left out, because turning address logging off erases it.
  - Each event is chained in the transaction that stores it, so a state change, its event and its hash commit together.
  - Pruning removes events from the start of the log in id order and, in the same transaction, moves the checkpoint (`audit_chain`) to the hash of the last event it removed. The events kept still verify.
  - The server verifies the chain at startup and hourly after changes, and logs the first broken link at error level without stopping. The owner verifies on demand through the route or `ot audit verify`.
  - Each export ends with the chain head (`{"chain": {"id", "hash"}}`), which the owner keeps outside the server as an anchor ([Audit log](../self-hosting/docker.md#checking-the-log-for-tampering)).
  - The public demo removes a visitor's events with their sandbox and rebuilds the chain over the rest (`audit.RechainTx`). A demo log is not evidence.
- **Verified by.**
  - `TestChainDetectsAnEditedEvent`, `TestChainDetectsADeletedEvent`, `TestChainDetectsReordering`, `TestChainDetectsAMissingHash`, `TestChainSurvivesPruning`, `TestPruneKeepsTheChainContiguous`, `TestChainFreshDatabase`, `TestChainStartsAtTheTail`, `TestChainIgnoresAddressScrubbing`, `TestChainHashVector` (`internal/audit/chain_test.go`).
  - `TestMigrationAuditChainStartsAtTheTail` (`internal/store`), `TestAuditVerifyRoute` and `TestAuditExportRecordsItself` (`internal/httpapi`), `TestHousekeepingReportsABrokenAuditChain` (`internal/tenant`), `TestAuditVerify` (`internal/cli`).
- **Not defended.**
  - There is no key. Someone who can write the database can recompute every hash, or cut off the newest events, and the chain still verifies. Only a chain head kept outside the server reveals that.
  - Moving the checkpoint forward hides the removal of the oldest events. It looks like pruning. Compare `checkpoint.id` with the retention and a kept anchor.
  - Events recorded before the chain existed (before migration 0060) have no hash and are not covered.

## Accepted risks

- **The operator.** Whoever runs the server can read the database and the secrets files. TOTP secrets are stored in plain form because the server computes codes from them. End-to-end encryption protects content only, and only while the operator does not change the served code, which installed apps check against the signed release where the platform allows; report-only for now ([Signed app code](signed-app.md)).
- **The audit log is tamper-evident, not tamper-proof.** Someone with write access to the database file can rewrite the whole hash chain or cut off its newest events. Only a chain head kept outside the server reveals that ([Audit log](#audit-log)).
- **Rolling back** to a binary older than a security fix re-opens that issue. For example, deactivated accounts could sign in again on a server older than user administration. There are no down-migrations.
- **The project's push relay and its key at Apple** are one point that, if compromised, can send notifications to every registered iPhone ([Malicious or compromised push relay](#malicious-or-compromised-push-relay)).
- **Availability** rests on one process. Host mode shares that process between tenants.
- **Leaked capability links** (public lists, task pages, calendar feeds) give their access to anyone holding them until revoked.
- **Backups made before a purge** still contain plaintext history and permanently deleted items.
