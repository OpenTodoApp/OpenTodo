## ADDED Requirements

### Requirement: Routine address
A routine whose trigger is `webhook` SHALL run only when its address is called: `POST /api/v1/hooks/{secret}`, a public route whose credential is the secret in the address. A call SHALL run the routine now, as the person who made the address, with the source `webhook`, under every limit and check of a manual run (rate, daily cap, the server's pause, the automations switch, a shared routine's member check, an encrypted account's device), and SHALL answer 200 with `{run_id, outcome}` and nothing else of the routine. The trigger's output is the day of the call. The request's body SHALL NOT be read. An `Idempotency-Key` header of at most 64 characters SHALL make a repeated call answer the first run without running again. A routine that is off, deleted, or whose trigger is no longer `webhook` SHALL not run: off answers 409 `routine_off`, the others 404 `not_found`. The address is server state: never synced, never exported, kept only as the hash of its secret. The run is written through the op log like every run, so devices get its changes when they sync; offline devices see them after their next sync.

#### Scenario: Steps from a phone shortcut
- **WHEN** "Steps done" logs the habit Walk as done and its trigger is `webhook`, and a phone shortcut posts to its address
- **THEN** today's record of Walk is done, the answer is 200 with the run's id and outcome, and the run is in the routine's history with source `webhook`

#### Scenario: A retried call
- **WHEN** Home Assistant posts twice with the same `Idempotency-Key` because the first answer was lost
- **THEN** the routine runs once and both answers carry the same run

#### Scenario: Wrong secret
- **WHEN** a client posts to `/api/v1/hooks/oth_wrong`
- **THEN** the response is 404 `not_found`, and after ten such misses in a minute every call from that address answers 429 `rate_limited`, a right secret included

#### Scenario: Too many calls
- **WHEN** an address is called a 61st time within an hour
- **THEN** the response is 429 `rate_limited` and nothing runs

#### Scenario: Routine off
- **WHEN** the routine is turned off and its address is called
- **THEN** the response is 409 `routine_off` and nothing runs

#### Scenario: Trigger changed
- **WHEN** the routine's trigger is changed to a schedule and the old address is called
- **THEN** the response is 404 `not_found` and nothing runs

#### Scenario: On a demo
- **WHEN** a client posts to an address on a demo instance
- **THEN** the response is 403 `demo_restricted`

### Requirement: Managing a routine's address
`GET /api/v1/rules/{id}/hook` SHALL answer `{hook: {created_at, last_used_at} | null}`. `POST /api/v1/rules/{id}/hook` SHALL make the routine's address, or replace it so the old one stops working at once, and answer 201 with `{hook, url}`, the only time the secret is shown. `DELETE /api/v1/rules/{id}/hook` SHALL remove it and answer 204. Making or removing an address SHALL need a recent sign-in, and only a person who may run the routine SHALL manage its address; a routine whose trigger is not `webhook` SHALL answer 400 `not_webhook` to POST. Each change SHALL be recorded in the audit log without the secret. The routine editor SHALL offer "When an app calls its address" in the When list; its details SHALL say to save first for a new routine, then offer Create address, show the address once, and afterwards show when it was made and last called with New address and Remove, each confirmed inside the card. A run started by the address SHALL show "Called from its address" in the run history. Managing the address needs a connection; offline the details say so.

#### Scenario: Create and copy
- **WHEN** the user saves "Steps done" with the trigger "When an app calls its address" and taps Create address
- **THEN** the details show the address once with a Copy button, and afterwards "Made just now · never called" with New address and Remove

#### Scenario: Replace
- **WHEN** the user confirms New address
- **THEN** the old address answers 404 and the new one is shown once

#### Scenario: Routes require authentication
- **WHEN** a request without credentials calls `GET`, `POST` or `DELETE /api/v1/rules/{id}/hook`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Read token
- **WHEN** a `read` token posts to `/api/v1/rules/{id}/hook`
- **THEN** the response is 403 and no address is made

#### Scenario: Another trigger
- **WHEN** a client posts to `/api/v1/rules/{id}/hook` for a routine triggered by a schedule
- **THEN** the response is 400 `not_webhook` and no address is made
