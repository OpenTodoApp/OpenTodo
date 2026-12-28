## MODIFIED Requirements

### Requirement: Provider configuration
The owner SHALL configure at most one provider through `GET`/`PUT /api/v1/settings/oidc` (issuer, client id, client secret, display name, and the provisioning, SSO-only, provider-logout, profile-picture (`syncPictures`) and missing-email-confirmation (`trustMissingEmailVerified`, off by default) switches) and check it with `POST /api/v1/settings/oidc/test`. The secret SHALL never be returned. Every field SHALL have an optional `OPENTODO_OIDC_*` variable (`ISSUER`, `CLIENT_ID`, `CLIENT_SECRET` or `CLIENT_SECRET_FILE`, `DISPLAY_NAME`, `SCOPES`, `ALLOW_PROVISION`, `SSO_ONLY`, `PROVIDER_LOGOUT`, `SYNC_PICTURES`, `TRUST_MISSING_EMAIL_VERIFIED`) that overrides the stored value and locks the field while it is set; the override SHALL NOT be stored, so the stored value applies again without the variable. An invalid value, both client secret variables together, or an unreadable or empty secret file SHALL stop startup with a message naming the variable and never the secret. Configuration is server state, not synced, unavailable offline.

#### Scenario: Owner configures and tests
- **WHEN** the owner saves an issuer whose discovery document is reachable and runs the test
- **THEN** the save returns 200 with the secret masked and the test returns 200 with the provider's authorization and token endpoint hosts

#### Scenario: Member or anonymous access
- **WHEN** a member or an anonymous request reads or writes the provider settings
- **THEN** the response is a 403 `forbidden` error for the member and a 401 `unauthorized` error for the anonymous request

#### Scenario: Invalid issuer
- **WHEN** the issuer is not an https URL, or discovery fails or returns an issuer that differs from the configured one
- **THEN** the save or test returns a 400 `invalid_input` error naming the problem and the previous configuration stays in force

#### Scenario: Environment variables lock the form
- **WHEN** `OPENTODO_OIDC_ISSUER` is set and the owner reads the settings
- **THEN** the response marks the issuer as managed by the environment and a `PUT` changing it is refused with `invalid_input`

#### Scenario: Profile picture switch
- **WHEN** the owner saves `syncPictures: true`
- **THEN** the response carries `syncPictures: true`, the change is recorded as `settings.changed` (`oidc.sync_pictures`), and the next provider sign-in syncs the picture

#### Scenario: Missing email confirmation switch
- **WHEN** the owner saves `trustMissingEmailVerified: true`
- **THEN** the response carries it, the change is recorded as `settings.changed` (`oidc.trust_missing_email_verified`), the panel shows a warning while it is on, and the server logs a warning at every start while it stays on

#### Scenario: A switch set in the environment
- **WHEN** the owner had saved `allowProvision: true` and the server starts with `OPENTODO_OIDC_ALLOW_PROVISION=false`
- **THEN** the settings answer `false` managed by the environment, a `PUT` with `true` is refused with `invalid_input`, and after a start without the variable the saved `true` applies again

#### Scenario: Missing email confirmation from the environment
- **WHEN** the server starts with a provider configured and `OPENTODO_OIDC_TRUST_MISSING_EMAIL_VERIFIED=true`
- **THEN** the panel shows the same warning as for the switch and the server logs it at start

#### Scenario: Client secret from a file
- **WHEN** `OPENTODO_OIDC_CLIENT_SECRET_FILE` names a file holding the secret
- **THEN** its trimmed content is the client secret and the field is locked
