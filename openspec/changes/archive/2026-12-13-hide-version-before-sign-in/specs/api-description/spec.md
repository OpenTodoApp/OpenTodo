## MODIFIED Requirements

### Requirement: The description is served and published
The server SHALL serve the description of its own release at `GET /api/v1/openapi.json` without signing in, with caching headers and compression for clients that accept it. Its `info.version` SHALL be the server's version only for a request with a valid session or API token, cached by that client alone; for any other request it SHALL be `1`, the version of the API, so a visitor does not learn which release the server runs. Every release SHALL publish the same file as a release asset and in the site bundle, so the website links the description of the release it pins. The route SHALL answer the same on a demo instance.

#### Scenario: Reading the description without an account
- **WHEN** a client without a session or token requests `GET /api/v1/openapi.json`
- **THEN** the server answers 200 with the description of its release, whose `info.version` is `1`

#### Scenario: Reading the description signed in
- **WHEN** a client with a session or API token requests `GET /api/v1/openapi.json`
- **THEN** the server answers 200 with the same description, whose `info.version` is the server's version, with `Cache-Control: private`

#### Scenario: A method the route does not have
- **WHEN** a client sends `POST /api/v1/openapi.json`
- **THEN** the server refuses it with a 4xx answer in the JSON error envelope and changes nothing

#### Scenario: Offline and sync
- **WHEN** a device is offline
- **THEN** nothing in the app depends on the description; it is read by tools, not by the app, and no op or synced data is involved
