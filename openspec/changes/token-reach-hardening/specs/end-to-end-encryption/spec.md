# Spec Delta

## ADDED Requirements

### Requirement: Reading the key record needs a personal credential
`GET /api/v1/encryption/keys` SHALL answer a session and the person's own `full`, `admin`, `agent` and `app` tokens. It SHALL refuse a `read` token, and every access token issued to an AI app through an OAuth grant whatever its scope, with 403 `insufficient_scope` naming the accepted credentials, before reading the record. A request without credentials SHALL get 401 `unauthorized`. The record is server state; offline behaviour and convergence are unaffected.

#### Scenario: Session or personal token
- **WHEN** a signed-in browser, or the person's own `full`, `agent` or `admin` token, reads the key record of an encrypted account
- **THEN** the response is 200 with the wrapped record

#### Scenario: Read token
- **WHEN** a `read` token reads the key record
- **THEN** the response is 403 `insufficient_scope` and carries no part of the record

#### Scenario: Token of a connected AI app
- **WHEN** the access token of an `agent` grant made through OAuth reads the key record
- **THEN** the response is 403 `insufficient_scope` and carries no part of the record

#### Scenario: The app on a phone
- **WHEN** the OpenTodo app reads the key record with its `app` token to unlock on the device
- **THEN** the response is 200 with the wrapped record

#### Scenario: Anonymous request
- **WHEN** a request without credentials reads the key record
- **THEN** the response is 401 `unauthorized`
