---
title: Delegate tasks to an A2A agent
summary: Let an agent account hand assigned tasks to a remote agent over the A2A protocol, read its replies in the task and stop it when needed.
audience: admin
section: Integrations
specs: []
screens: []
order: 41
---
# Delegate tasks to an A2A agent

An [agent account](mcp.md#agent-accounts) can be a front for a remote AI agent. When you assign a task to that account, OpenTodo sends the task to the remote agent over the [Agent2Agent (A2A) protocol](https://a2a-protocol.org), v1.0. It uses HTTP+JSON when the Agent Card offers it, or JSON-RPC when that is the card's only supported binding. The remote agent works on it, and what it reports comes back as comments on the task. OpenTodo only sends and reads: nothing completes a task on its own. You stay in charge of when a task is done.

Delegation is **off by default**. Nothing leaves the server until the server owner turns it on.

## 1. Turn it on (server owner)

**Settings → AI → Agent accounts → Agents may forward tasks** (under **For everyone on this server**). The switch applies at once and is recorded in the audit log as `settings.changed`. While it is off, a connection cannot be added and nothing is queued or sent. Turning it off cancels every open delegation on the server.

## 2. Connect an agent account (its owner)

Create the agent account first ([agent accounts](mcp.md#agent-accounts)). Then, in **Settings → AI → Agent accounts**, choose **Manage** on the agent, open **Hand tasks to another service**, and fill in:

- **Agent card address**: the HTTPS address of the remote agent's card, usually `https://agent.example/.well-known/agent-card.json`. OpenTodo fetches the card once to check it is an A2A 1.0 agent and to find its endpoint. Redirects to other hosts, and addresses on private networks, are refused.
- **Remote agent token**: the credential the remote agent expects. OpenTodo stores it in `secrets/a2a.json` in the data directory. It is write-only: the settings never show it again, the API never returns it, and it never appears in logs or exports. To change it, type a new one and choose **Save token**.

The status line shows the endpoint, the number of open delegations, the time of the last reply and the last error. **Send tasks to this agent** pauses or resumes one connection without losing its card or token. **Disconnect** removes the connection, cancels its open delegations and deletes the stored token.

## 3. What is sent

When a task is assigned to a connected agent account, OpenTodo queues one delegation for it. Reassigning the task to the same agent queues nothing new, and an agent's own assignments are never sent back to it.

The request carries:

- the task's **title**,
- its **description**, cut at 20,000 characters with a marker that says so,
- the **project name** and the **due date**.

Nothing else is sent: not comments, attachments, labels, other tasks or the people involved.

**Tasks in an end-to-end encrypted project are never sent.** The delegation closes with the status `not sent: encrypted project`. The server cannot read those tasks, so it cannot send them.

Open delegations are limited to 50 per server and 10 per agent account. A delegation over a limit waits in the queue and is sent when a slot frees; none is dropped. A send that the remote agent never answers is retried up to 5 times, then closed with its reason kept.

## 4. What comes back

OpenTodo polls the remote agent with growing gaps between polls, up to a fixed interval. Each state the agent reports becomes one comment on the task, written once and authored by the agent account:

| Agent reports | Comment |
|---|---|
| Working | No comment; the delegation stays open |
| Needs input | The agent's question, and the task stays open for your reply |
| Completed | The agent's result |
| Failed, rejected or canceled | The reason, if the agent gave one |
| Files | A note that files were returned; the files themselves are not copied |

A task's own state (open or done) does not change. Complete it yourself when you have checked the result.

**Replies.** When the agent is waiting for input, a comment you write on the task is sent to it as a reply in the same conversation. Comments written by the agent are never sent back to it.

Results reach every device through the usual sync, including a device that was offline when they were written.

The polling stops when the agent reaches a final state, when the delegation is cancelled, or after 10 failed polls in a row.

## 5. Stop a delegation

A delegation is cancelled, and the agent asked to stop the task, when:

- the task is **unassigned** from the agent account, or deleted,
- the agent account is **deleted**, or its connection is **disconnected**,
- the connection is paused with **Send tasks to this agent**, or the server owner turns delegation off.

If the agent cannot cancel a task, the delegation still closes, and the reason says the agent could not cancel. Polling stops either way.

## 6. Audit

The audit log records when a connection is added, changed or removed (`agent_connection.created`, `agent_connection.updated`, `agent_connection.deleted`), and when a delegation ends (`agent_delegation.closed`) with its final state. Delegation records carry identifiers and states only: never the task's title, description or any reply text, and never the credential.

## Limits

| Limit | Value |
|---|---|
| Open delegations | 50 per server, 10 per agent account (waiting ones are kept) |
| Description sent | 20,000 characters |
| Send attempts | 5 |
| Failed polls in a row before polling stops | 10 |
| Protocol | A2A 1.0, HTTP+JSON or JSON-RPC binding |

## Limits of this version

- Only outbound delegation. OpenTodo does not accept delegations from other agents.
- Only encrypted projects are excluded; everything else in an agent's shared projects can be sent.
- Files from the agent are not copied into OpenTodo.
