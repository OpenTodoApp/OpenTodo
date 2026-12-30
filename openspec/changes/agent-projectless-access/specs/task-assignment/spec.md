# Spec Delta: `task-assignment`

## Purpose

Extends `task-assignment` so a task owner can assign their own active agent accounts to projectless tasks (`project_id = null`, including Inbox, Today, Upcoming, and Someday), while keeping offline convergence and project-boundary invariants intact.

## MODIFIED Requirements

### Requirement: Assignee field
*(Existing: In a shared project the assignee MUST be a current member; in the Inbox or an unshared project it MUST be the owner or empty.)*

In a shared project, the assignee MUST be a current member. In a projectless scope (`project_id = null`, including Inbox and dated/scheduled projectless tasks), the assignee MUST be empty, the task owner, or an active (non-disabled) agent account owned by the task owner; the same rule SHALL apply to `co_assignees`. Either the task owner or a currently assigned/co-assigned active agent (when the owner's AI write switches allow writes) MAY set `assignee_id` or `co_assignees` within that set. Assigning a projectless task to another human user, another user's agent account, or a disabled agent account SHALL be rejected with reason `not_a_member`. The field SHALL continue to be written and synced as an ordinary operation, so assigning works offline from the cached directory and concurrent assignments converge to the one with the greater timestamp.

#### Scenario: Owner assigns a projectless task to their own active agent
- **WHEN** Alice assigns a projectless task in her Inbox (or scheduled for Today) to her active agent account "Triage"
- **THEN** the `assignee_id` op is accepted, synced to all of Alice's devices, and displays "Triage" as the assignee

#### Scenario: Assigning a projectless task to someone else's agent or a disabled agent is rejected
- **WHEN** Alice's device submits an assignment on a projectless task naming Bob's agent account or a disabled agent account
- **THEN** the operation is rejected with reason `not_a_member`, the task keeps its previous assignee everywhere, and Alice's device restores that value

#### Scenario: Offline assignment to an agent that is disabled before sync
- **WHEN** Alice assigns a projectless task to her agent "Triage" offline, disables "Triage" from another device, and then reconnects
- **THEN** the offline assignment op is rejected with reason `not_a_member` and Alice's device converges to unassigned

#### Scenario: Assigned agent delegates a projectless task to another agent of the same owner
- **WHEN** Alice assigns a projectless task to her active orchestrator agent "PM" (with writes enabled), and "PM" assigns or co-assigns the task to Alice's active specialist agent "Developer"
- **THEN** the assignment op is accepted, "Developer" gains visibility to that task, and per `a2a-dispatch` this agent-authored assignment does not auto-queue an A2A delegation

---

## ADDED Requirements

### Requirement: Unassign when moving a projectless task to an inaccessible project
When a projectless task (`project_id = null`) assigned to an agent account (via `assignee_id` or `co_assignees`) is moved into a project where that agent is not an effective member (including a project with **"Keep away from AI assistants"** enabled or where the agent is left out), the server SHALL clear the agent from `assignee_id` and `co_assignees` with server-authored operations (`device: server`), and cancel any queued or open A2A delegation for that task.

#### Scenario: Projectless task assigned to an agent is moved into a kept-away project
- **WHEN** Alice moves a projectless task assigned to her agent "Triage" into project "Private" which has "Keep away from AI assistants" enabled
- **THEN** the task is unassigned by a server-authored operation, all devices converge to unassigned after sync, and any open A2A delegation for that task is cancelled
