# Spec Delta: `comments`

## Purpose

Extends `comments` so a task owner can `@mention` an active agent account in comments on a projectless task (`project_id = null`) when that agent is already assigned or co-assigned to the task, without turning `@mention` into a visibility grant.

## MODIFIED Requirements

### Requirement: Mentions
A comment body MAY mention project members as `@name` in a shared project; the client SHALL offer completion from the local membership cache, and the mentioned account ids SHALL be stored with the comment. The server SHALL keep only mentions of current members and SHALL notify each mentioned member through the notification hook. On a projectless task (`project_id = null`), a comment body MAY mention an active (non-disabled) agent account owned by the task owner **only** when that agent is already assigned (`assignee_id` or `co_assignees`) on that task; the client SHALL offer `@name` completion for those assigned agents from the local cached directory so mentions work offline, and the stored `mentions` list SHALL converge via ordinary comment-op last-writer-wins. The server SHALL keep mentions of currently assigned/co-assigned active agents on that projectless task and SHALL drop any other account ids (including unassigned agents or other users) while still storing the comment. Mentioning an agent SHALL NOT by itself grant read/write visibility to a projectless task.

#### Scenario: Mention a member
- **WHEN** Alice types `@Bo`, picks Bob and posts the comment
- **THEN** Bob is listed in the comment's mentions and receives an unread notification naming Alice and the task after his next sync

#### Scenario: Mention a non-member
- **WHEN** a device submits mentions that include an account not in the project
- **THEN** that id is dropped from the stored mentions, the comment is still stored, and no notification is sent for it

#### Scenario: Mention an assigned agent on a projectless task
- **WHEN** Alice has a projectless task assigned (or co-assigned) to her active agent "Triage", types `@Tri`, picks "Triage", and posts the comment (online or offline)
- **THEN** "Triage" is stored in the comment's mentions once synced and rendered as a mention on all devices

#### Scenario: Mention an unassigned agent on a projectless task is dropped
- **WHEN** Alice posts a comment on an unassigned projectless task (or one assigned only to Alice) whose mentions include her agent "Triage"
- **THEN** the comment is stored, "Triage" is dropped from the comment's stored mentions, and "Triage" still receives `not_found` for the task

#### Scenario: Unassigning the agent revokes access despite an existing mention
- **WHEN** Alice unassigns "Triage" from a projectless task that has a prior comment mentioning "Triage"
- **THEN** "Triage" immediately receives `not_found` for the task and its comments
