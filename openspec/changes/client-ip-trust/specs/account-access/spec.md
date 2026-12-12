# Spec Delta

## ADDED Requirements

### Requirement: Server-wide ceiling on failed password sign-ins
In addition to the per-address and per-account limits, the server SHALL count failed password sign-ins across all accounts and addresses, unknown emails included, in 15-minute windows. Once a window holds 100 failures, until it ends, a password sign-in without a known-device cookie for the account named by its email SHALL be refused with 429 `rate_limited` and `Retry-After` before the password is checked. Successful sign-ins SHALL NOT count. The count is kept like the other limits.

#### Scenario: Spraying from many addresses
- **WHEN** 100 password sign-ins for different accounts, each from a different forwarded address, fail within 15 minutes
- **THEN** the next password sign-in from a browser without a known-device cookie is refused with 429 `rate_limited` and a `Retry-After` header, and its password is not checked

#### Scenario: Known browser keeps working
- **WHEN** the ceiling is reached and a member signs in with the correct password from a browser that signed in to that account before
- **THEN** the sign-in succeeds

#### Scenario: Other ways in
- **WHEN** the ceiling is reached and a person signs in with a passkey or single sign-on, or a device uses its session or token
- **THEN** each works as usual

#### Scenario: Window ends
- **WHEN** the 15-minute window in which the ceiling was reached ends
- **THEN** password sign-ins from any browser are checked again

#### Scenario: Restart keeps the ceiling
- **WHEN** the ceiling is reached and the server restarts within the window
- **THEN** password sign-ins without a known-device cookie are still refused until the window ends

#### Scenario: Audited once
- **WHEN** the ceiling refuses its first sign-in in a window
- **THEN** one `rate_limited` audit event with reason `sign_in_ceiling` is recorded and the log has one warning

### Requirement: Known-device cookie
After every successful sign-in in a browser, the server SHALL set an HttpOnly, `SameSite=Lax` device cookie, `Secure` over https, valid 180 days, holding a random id that the server stores only as a hash next to the account, at most 20 per account with the oldest dropped. It SHALL only let a password sign-in be checked while the server-wide ceiling is reached; it SHALL never skip the password or the second factor. Deleting the account removes its devices. Server state, not synced.

#### Scenario: Cookie after sign-in
- **WHEN** a member signs in with the correct password, or with a passkey or single sign-on
- **THEN** the response sets the device cookie and the server keeps only its hash

#### Scenario: Cookie of another account
- **WHEN** the ceiling is reached and a browser holding a device cookie for Alice signs in as Bob
- **THEN** the sign-in is refused with 429 `rate_limited` before the password is checked

#### Scenario: No second-factor bypass
- **WHEN** a member with a second factor signs in with a device cookie and without a remembered browser
- **THEN** the second step is still required
