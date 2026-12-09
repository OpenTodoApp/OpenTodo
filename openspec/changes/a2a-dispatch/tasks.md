# Tasks

## 1. Connection storage and owner controls

- [x] 1.1 Add migration `internal/store/migrations/0082_a2a_dispatch.sql` creating `a2a_connections` and `a2a_delegations` with indexes on `next_due_at` and `agent_user_id`; verify with `go test ./internal/store/...`
- [x] 1.2 Add the owner switch `integrations.a2a` (off by default, no environment variable) in `internal/settings` with its GET/PUT routes behind `ownerOnly`; verify that a non-owner gets 403 and a switch-off server queues nothing, with `go test ./internal/settings/... ./internal/httpapi/...`
- [x] 1.3 Implement the connection routes `GET/PUT/DELETE /api/v1/agents/{id}/a2a` in `internal/httpapi` with write-only credentials in `<data>/secrets/a2a.json`, the card-URL and version checks, and 404 for non-owners; verify with `go test ./internal/a2a/... ./internal/httpapi/...`

## 2. Agent Card and client

- [x] 2.1 Add `internal/a2a` with the Agent Card fetch (through `internal/outbound`, no redirects to other hosts, size limit) and the version-1.0 check; verify with unit tests against an in-process fake agent in `internal/a2a/a2atest`
- [x] 2.2 Implement `SendMessage`, `GetTask` and `CancelTask` over the v1.0 bindings with timeouts and response size limits; verify the three operations against `a2atest` including a timeout followed by a retry that reuses the delegation id

## 3. Delegation queue and triggers

- [x] 3.1 Register the assignment sink in `internal/a2a` (ignoring the agent's own assignments, covering rotation turns) and enqueue one delegation per assignment through `internal/deliveryq`; verify with `go test ./internal/a2a/... ./internal/sync/...` that reassigning to the same agent queues nothing
- [x] 3.2 Enforce the content rules: title, description (truncated at 20,000 characters with a marker), project name, due date; refuse encrypted projects with the status "not sent: encrypted project"; verify with tests that other fields never reach the request body
- [x] 3.3 Enforce the open limits (50 per server, 10 per agent) with queued delegations kept, not dropped; verify with a test that the 51st delegation waits and is sent after a slot frees
- [x] 3.4 Reserve device `a2a:<connection-id>` in `sync.ReservedDevice` and add it to `testdata/reserved_devices.json`; verify with `go test ./internal/sync/...`

## 4. Status, results and follow-up

- [x] 4.1 Implement the polling job on the jobs leader with exponential backoff capped at a fixed interval and the consecutive-failure stop; verify with a fake clock test that backoff grows and stops after the limit
- [x] 4.2 Map agent states to comments (input-required, completed, failed/rejected/canceled, file parts replaced by a note), each written once per delegation under device `a2a:<connection-id>` and author = agent account; verify with a test per state that the task's completion state is unchanged
- [x] 4.3 Send human comments on `input-required` tasks as replies in the same `taskId`/`contextId`, never echoing the agent's own comments; verify with a test that an agent comment queues nothing
- [x] 4.4 Request cancellation on unassign, delete, or connection disable/delete, record "could not cancel" when unsupported; verify with `a2atest` that polling stops after cancellation

## 5. Privacy, audit and offline

- [x] 5.1 Add `agent_connection.created|updated|deleted` and `agent_delegation.closed` to the closed audit catalogue with an allow-list of details (no title, no description); verify with `go test ./internal/audit/...` that a delegation's audit details contain no task text
- [x] 5.2 Verify that a credential never appears in responses, exports or logs: `go test ./internal/a2a/... ./internal/httpapi/... ./internal/export/...`
- [x] 5.3 Verify offline behavior: results converge to a device that was offline (a sync test in `internal/sync` applying the agent's comment ops to a second device)

## 6. Settings UI, documentation and changelog

- [x] 6.1 Add the connection editor, the owner switch and the status line (enabled, last poll, open delegations, last error) to Settings → AI assistants in `web/src/app`; verify with `npm test` and `npm run build` in `web/`, plus a Storybook story for any new reusable component (`make storybook`)
- [x] 6.2 Document delegation, privacy, limits and the encrypted-project exclusion in `docs/`, update `docs/contributing/packages.md`, and run `make docs && make docs-check`
- [x] 6.3 Add the changelog fragment `changelog.d/Added/a2a-dispatch.md`; verify with `make check`

## 7. Verification

- [ ] 7.1 Run `make check` and `openspec validate a2a-dispatch --strict`; confirm both pass

## Workflow follow-up

- Apply `agent-accounts` first; this change's tasks assume agent accounts exist.
- Archive the change after implementation and review are complete, then run `openspec validate --all --strict`.
