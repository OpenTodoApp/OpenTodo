# Spec Delta: `rich-text-editing`

## Purpose

Extends `rich-text-editing` (*Mentions in notes*) so a task owner can `@mention` an active agent account in a projectless task's notes (`description` / `notes_doc`, stored in `note_mentions`) when that agent is already assigned or co-assigned to the task, matching `comments` (*Mentions*) without turning `@mention` into a visibility grant.

## MODIFIED Requirements

### Requirement: Mentions in notes
A task's notes MAY mention project members as `@name` in a shared project; the editor SHALL offer completion from the local membership cache, and the device SHALL write the mentioned account ids to an additive `note_mentions` list on the task in the same mutation as the note. The server SHALL keep only mentions of current members of the task's shared project and SHALL notify each account newly listed, naming the actor, the task and that the mention is in its notes; an account already listed SHALL NOT be notified again by later edits. Mentions converge like any other node of the document, and the id list converges by last-writer-wins. On a projectless task (`project_id = null`), a task's notes MAY mention an active (non-disabled) agent account owned by the task owner **only** when that agent is already assigned (`assignee_id` or `co_assignees`) on that task; the editor SHALL offer `@name` completion for those assigned agents from the local cached directory so mentions work offline, and `note_mentions` SHALL converge by last-writer-wins alongside the note document. The server SHALL keep `note_mentions` of currently assigned/co-assigned active agents on that projectless task and SHALL drop any other account ids (including unassigned agents or other users) while keeping the note. Mentioning an agent in a task's notes SHALL NOT by itself grant read/write visibility to a projectless task.

#### Scenario: Mention in a note
- **WHEN** Alice types `@Bo` in the notes of a shared task, picks Bob and the note saves
- **THEN** `note_mentions` contains Bob's id, Bob receives an unread notification naming Alice and the task "in its notes" after his next sync, and the projection reads `@Bob`

#### Scenario: Edited note does not re-notify
- **WHEN** Alice fixes a typo in the same note later
- **THEN** Bob receives no new notification

#### Scenario: Non-member dropped
- **WHEN** a device submits `note_mentions` with an id that is not a member of the project
- **THEN** that id is dropped from the stored list, the note is kept, and nobody is notified for it

#### Scenario: Mention an assigned agent in a projectless task's notes
- **WHEN** Alice types `@Tri` in the notes of a projectless task assigned (or co-assigned) to her active agent "Triage", picks "Triage", and the note saves (online or offline)
- **THEN** `note_mentions` keeps "Triage"'s id after sync and the plain-text `description` projection reads `@Triage`

#### Scenario: Mention an unassigned agent in a projectless task's notes is dropped
- **WHEN** Alice saves a note mentioning "Triage" on an unassigned projectless task (or one assigned only to Alice)
- **THEN** "Triage" is dropped from `note_mentions`, the note text is kept, and "Triage" still receives `not_found` for the task
