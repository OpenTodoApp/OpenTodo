# Proposal

## Why

An agent account (see `agent-accounts`) can already be assigned tasks, but assignment only changes a field: the agent has to notice the task on its own schedule. People want to delegate. "Email assistant" should receive the task "reply to the landlord" the moment it is assigned, work on it on its own runtime, and report back in the task. Agents built on the A2A protocol (Linux Foundation, v1.0) are the open standard for this handoff, so OpenTodo can delegate to any compliant agent without a bespoke integration.

## What Changes

- Add an owner switch **Send assigned tasks to agents** (off by default, `integrations.a2a`), in the same style as the issue and channel switches.
- Let the owner of an agent account configure one **A2A connection**: an Agent Card URL plus an optional bearer credential, stored write-only on the server. Both URLs go through the outbound policy.
- When a task is assigned to an agent account with an enabled connection (including a turn passed by rotation), the server queues one delegation to that agent: the task's title, description, project name and due date, nothing else.
- The server polls the agent's task for status with backoff and writes what the agent reports back to the task as comments, authored by the agent account: questions when the agent needs input, the final text when it completes, and a plain note when it fails or is cancelled.
- A human comment on a task whose delegation is waiting for input is sent to the agent as the reply, in the same A2A conversation.
- A completed delegation never completes the task. Completion stays a human action (**You approve every change**).
- Unassigning the task, deleting it, or disabling the agent cancels the open delegation where the agent supports cancellation.
- Connections, delegations and their last errors are visible in Settings → AI assistants.
- No new mandatory environment variable and no change to the op log format. Agent results are ordinary comment ops on the existing op log.

## Out of Scope

- **Inbound A2A** (OpenTodo as an A2A server other agents can delegate to). Needs a public route and an advertised card; deferred.
- **Push callbacks** from the agent. Status comes from polling, so no inbound route is opened.
- **Encrypted projects.** The server cannot read encrypted task content, so delegation is refused for them in v1. Device-side dispatch is a later change.
- **File and image parts** in agent results. Text only in v1; other parts are noted, not stored.
- **A2A protocol versions other than v1.0.** Agent Cards declaring another version are shown as unsupported.
- **Automatic task completion, automatic unassignment, or any write by the agent outside its capability ceiling** (see `agent-accounts`).

## Roadmap

Frontier AI integration. Not yet listed in `ROADMAP.md`; to be added when this change is accepted, after `agent-accounts`.

## Capabilities

### New Capabilities
- `a2a-dispatch`: Owner-enabled delegation of assigned tasks from OpenTodo to external A2A agents, with status polling, results written back as comments, human follow-up replies, and cancellation.

### Modified Capabilities
<!-- None. Assignment events, the notification sink, and the outbound policy are reused without changing their requirements. -->

## Impact

- **Depends on** `agent-accounts`: delegation targets are agent accounts. Implementation starts only after that change is applied.
- **Backend**: `internal/a2a` (new package: Agent Card fetch, A2A client for the v1.0 operations used, polling, mapping of task states to comments), `internal/channels`-style sink on the assignment and comment events (`internal/sync`), a delivery queue through `internal/deliveryq`, `internal/outbound` for every request, `internal/audit` (closed catalogue of delegation events; no task content in logs), `internal/httpapi` (connection and status routes behind `ownerOnly`/`signedIn` policies), `internal/settings` (owner switch).
- **Device identity**: results are written with the reserved device `a2a:<connection-id>` (added to `ReservedDevice`, like `issues:`), so they cannot be forged by a client.
- **Secrets**: connection credentials in `<data>/secrets/a2a.json`, like issue tokens.
- **Frontend**: a connection editor and delegation status in Settings → AI assistants. No sidebar, list chrome or shortcut changes.
- **Docs**: `docs/` user and API documentation, `docs/contributing/packages.md`, changelog fragment.
- **Dependencies**: none new. Image and memory impact negligible.
