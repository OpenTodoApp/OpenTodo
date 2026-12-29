## 1. Server

- [x] 1.1 `internal/config` reads the five variables and the secret file, and refuses invalid values; verified by `TestOIDCEnvSwitches`, `TestOIDCEnvScopes`, `TestOIDCEnvClientSecretFile`
- [x] 1.2 `internal/oidc` overrides, locks and never stores each field; verified by `TestEnvLocksEverySwitch`
- [x] 1.3 The start-up warning covers the variable and names its source; verified by `TestWarnSSOTrustAtStart`

## 2. Web

- [x] 2.1 The save leaves out every locked field; verified by `SsoPanel.test.ts`

## 3. Docs

- [x] 3.1 `sso.md`, `configuration.md`, `coolify.md`, `api.md`, `docker-compose.yml`, `.env.example` and the changelog fragment; verified by `TestConfigurationReferenceIsComplete` and `make docs-check`
