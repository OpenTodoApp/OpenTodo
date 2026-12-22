# Design: project member management

## Context
Membership is server-side authorization data outside the op log (`internal/sync/members.go`). Project admins and owners change it through REST member routes; the UI calls them per person from `ShareDialog` and `WorkspaceMembers`. Agent tokens only write through the agent tool registry (`internal/agenttools`), and `agentRoute` fails closed for any route not listed.

## D1. Tools over a member editor
The three write tools do not plan a ChangeSet (membership is not an op). `Registry` exposes a `MemberEditor` interface, installed by the HTTP server (`memberTools` in `internal/httpapi/agent_members.go`), that performs the same sync calls and side effects as the REST member routes: project role check, `AddMemberTree` / `SetMemberRole` / `RemoveMemberTree`, `role.changed` and `project.member_added` audit events, routine checks, device wakeups, sub-project options and the last-owner/role rules. Calls still pass the write gate, token/account limits and `agent.write` audit through `Registry.Call`'s exec path.

## D2. Registered accounts and batch results
`user_ids` resolves each string as account id, then email, then exact name; `members` objects name one of `user_id`/`email`/`name` with a role (falling back to the top-level `role`). Unresolved or ambiguous people fail individually. A batch returns `{results: [{ok, user_id, name, email, role, status, error, message}], changed}`; one person's failure does not stop the others. A one-person call that fails returns a normal tool error (and the corresponding REST status on the agent route) so the existing single-member REST contract is preserved. Adding a registered account is direct membership (the caller named the account), matching the existing direct add for workspace directory members and own agent accounts; invitation-by-email stays the app's route for strangers.

## D3. Permissions and ownership
The caller's project role is checked once before a batch: non-members get `not_found`, viewers/editors get `forbidden` for add/update and for removing others (they may still leave themselves). Inside the batch, `sync` enforces admin viewer/editor limits, owner demotion/removal refusal (`forbidden` / `owner_must_transfer`), workspace directory membership and encrypted first-share refusal. Agent accounts never get these tools (`agentAccountAllowedWrites`).

## D4. Agent REST routes
`POST /projects/{id}/members`, `PATCH /projects/{id}/members/{userId}` and `DELETE /projects/{id}/members/{userId}` are added to `agentRoute` and translated into one-person calls of the tools. Because member tools are not ChangeSets, `handleAgentWrite` runs them through `Registry.Call` and answers the same REST shapes as the session routes (201 membership, 200 membership, 204 or 200 `{subprojects}`).

## D5. UI
`ShareDialog` and `WorkspaceMembers` add checkboxes on manageable rows, a select-all checkbox and a bulk bar with Remove and Change role. Bulk changes call the existing per-person REST routes and reload `listMembers` (or the workspace directory) immediately. The invite picker stays as it is (the project share dialog depends on the open member-picker PR #3449 on upstream main).
