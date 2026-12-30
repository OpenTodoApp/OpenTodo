# Tasks

## 1. Sync & Op Validation (`task-assignment`)
- [ ] **1.1** Allow `assignee_id` and `co_assignees` on `project_id = null` tasks to reference active (non-disabled) `agent_accounts` owned by `task.owner_id`, and allow currently assigned/co-assigned active agents (when owner AI write switches permit) to assign/co-assign other active agents of `task.owner_id` (rejecting other humans, other users' agents, or disabled agents with `not_a_member`).
  - *Verify:* `go test ./internal/sync/...` covers valid assignment, co-assignment, agent-to-agent delegation, disabled/foreign agent rejection (`not_a_member`), and offline convergence.
- [ ] **1.2** On moving a `project_id = null` task into a project where an assigned/co-assigned agent is not an effective member (including `"Keep away from AI assistants"` or left-out projects), emit server-authored unassignment ops (`device: server`, silent—no notification) and cancel any queued or open A2A delegation.
  - *Verify:* `go test ./internal/sync/... ./internal/a2a/...` confirms `assignee_id`/`co_assignees` cleared with `device: server` and open A2A delegation cancelled.

## 2. Agent Capability Ceiling & Mentions (`agent-accounts`, `comments`, `rich-text-editing`)
- [ ] **2.1** Extend agent REST and MCP read/write scope checks (`internal/httpapi`, `internal/agenttools`) to allow `project_id = null` tasks owned by `agent.owner_id` when `assignee_id == agent.user_id` or `agent.user_id IN co_assignees` (and `agent.disabled_at IS NULL`), returning `not_found` for all other projectless tasks.
  - *Verify:* `go test ./internal/httpapi/... ./internal/agenttools/...` verifies assigned/co-assigned visibility, `not_found` on unassigned/human-only tasks, and immediate `not_found` on unassign/disable.
- [ ] **2.2** Enforce E2EE A2A guard on encrypted personal scopes (`"not sent: encrypted project"`).
  - *Verify:* `go test ./internal/a2a/...` confirms no delegation is queued or sent when the personal scope is end-to-end encrypted.
- [ ] **2.3** Extend `@mention` retention on `project_id = null` tasks for `mentions` (`comments`) and `note_mentions` (`rich-text-editing`) to keep active agents owned by `task.owner_id` that are currently assigned/co-assigned on the task, dropping all other mentions while keeping the comment/note.
  - *Verify:* `go test ./internal/sync/... ./internal/httpapi/...` verifies assigned-agent mention retention and unassigned-agent mention dropping without granting visibility.

## 3. Frontend Picker & Mention Completion (`web/`)
- [ ] **3.1** Include the signed-in user's cached active agent accounts (with existing agent badge; omitting disabled agents) in the assignee/co-assignee picker for `project_id = null` tasks, online and offline.
  - *Verify:* `cd web && npm test && npm run build` passes with unit/component tests covering online and offline projectless assignee pickers.
- [ ] **3.2** Offer `@name` mention completion from the local cached directory for active agents currently assigned/co-assigned on a `project_id = null` task in both the comment composer and task notes editor.
  - *Verify:* `cd web && npm test && npm run build` passes with tests covering `@mention` completion on assigned projectless tasks.

## 4. Docs, Validation & Final Checks
- [ ] **4.1** Update `docs/` (agent accounts and task assignment docs) and add `changelog.d/Added/agent-projectless-access.md`.
- [ ] **4.2** Run `make check` and `openspec validate --all --strict`.
