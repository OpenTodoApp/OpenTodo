## MODIFIED Requirements

### Requirement: Health endpoint
`GET /healthz` SHALL require no authentication and SHALL return 200 when the database is reachable, otherwise 503. `GET /api/v1/health` SHALL give the same answer, for clients behind reverse proxies and platforms that answer `/healthz` themselves; both SHALL reveal nothing but the status, the sign-in capabilities and the version, whoever asks. The version SHALL be the server's version only for a request with a valid session or API token; for any other request the `version` field SHALL be present and empty, so a visitor does not learn which release the server runs and clients that require the field keep working.

#### Scenario: Healthy server
- **WHEN** a monitor requests `/healthz` without credentials
- **THEN** the response is 200 with `"status":"ok"` and `"version":""`

#### Scenario: Behind a proxy that reserves /healthz
- **WHEN** a client behind Pomerium or Google Cloud Run requests `/api/v1/health` without credentials
- **THEN** the request reaches the server and the response is 200 with `"status":"ok"` and `"version":""`, the same as `/healthz` answers

#### Scenario: Signed in or with a token
- **WHEN** a signed-in browser or a `read` API token requests `/api/v1/health`
- **THEN** the response is the same 200 answer with the server's version, and no account data

#### Scenario: An unknown token
- **WHEN** a request to `/healthz` carries a revoked or unknown API token
- **THEN** the response is 200 with `"version":""`, as without credentials

#### Scenario: Sign-in status before sign-in
- **WHEN** the sign-in page reads `GET /api/v1/auth/status` without a session
- **THEN** the answer carries `"version":""`, and once signed in it carries the server's version

#### Scenario: Database unreachable
- **WHEN** the database cannot be read and a monitor requests `/healthz` or `/api/v1/health`
- **THEN** both answer 503 with the error code `unhealthy`
