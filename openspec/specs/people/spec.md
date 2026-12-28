# people Specification

## Purpose
Lets a user keep the people in their life beside their tasks, privately, and see on one page what is open with each of them.

## Requirements

### Requirement: People switch
Each user SHALL have the additive `user_prefs` field `people` (`on` = on; empty or unknown = off, an unknown value is kept), editable offline, synced to that user's devices only and converging by last-writer-wins. Settings → Features SHALL show **People** as a switch, off by default. While off, no People space or saved person SHALL be offered anywhere, and nothing is deleted.

#### Scenario: Off by default
- **WHEN** a user who never changed the switch opens the app
- **THEN** the space switch and the assignee picker are as they were before People existed

#### Scenario: Turned off again
- **WHEN** a user with saved people turns People off and later on
- **THEN** the same people and links are there

### Requirement: Person entity
The system SHALL store personal `person` entities with a name of 1 to 80 characters, an optional nickname, ways to reach them, what they are about and what to remember, all content, and whether they are pinned or private. People SHALL work offline, sync to the author's devices only, converge per field by last-writer-wins, be encrypted under end-to-end encryption and be in the JSON export, which restores them with their links. OpenTodo SHALL never contact a person.

#### Scenario: Created offline
- **WHEN** Ada, offline, adds Marco and reconnects
- **THEN** Marco is on Ada's other devices and on nobody else's

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption adds a person
- **THEN** the server stores the name, ways, about and remember fields as ciphertext

### Requirement: Links between people and tasks
The system SHALL store personal `person_link` entities joining a person and a task as `waiting`, `talk` or `about`, at most one per pair. Links SHALL be made and removed offline, converge by last-writer-wins, and SHALL never be visible to other members of the task's project.

#### Scenario: The same link on two devices
- **WHEN** two offline devices of one user link the same person and task, and both sync
- **THEN** one link remains, with the role written last

#### Scenario: A task of a shared project
- **WHEN** Ada links a task of a project shared with Ben to a person
- **THEN** Ben's devices receive neither the person nor the link

### Requirement: What is open with a person
A person's page SHALL list the user's open tasks with them in three groups: **Waiting on** (tasks waiting on them), **To talk about** and **To do**. A group without tasks SHALL not show rows. A task that waits on a name without a link SHALL count for the one person with that name or nickname, ignoring case, and for nobody when several match. A task SHALL be linked to a person, moved to another group and taken off a person from its menu, each in one step of undo history. The page SHALL work offline and reflect remote changes live.

#### Scenario: A name typed before the person was saved
- **WHEN** "Boiler quote" waits on "marco" and the user saves a person named Marco
- **THEN** "Boiler quote" is under Waiting on, on Marco's page

#### Scenario: Two people with one name
- **WHEN** two saved people are named Marco and a task waits on "Marco" without a link
- **THEN** the task is on neither page

#### Scenario: Completed on the page
- **WHEN** the user completes a task on a person's page
- **THEN** the task is completed everywhere, and Undo reopens it

### Requirement: Import from a vCard file
The People space SHALL import a vCard file of at most 50 MB and 5,000 cards, read on the device, by showing the people found and importing only those the user chose. A card whose name and an email or phone match a saved person SHALL be marked as already there and be left out of choosing everybody. Import SHALL work offline and SHALL be undone as one step.

#### Scenario: Choosing who comes across
- **WHEN** a user opens a file of 300 cards and chooses 4
- **THEN** 4 people are added, and the other 296 are neither stored nor sent to the server

#### Scenario: Not a vCard file
- **WHEN** a user opens a file without any card
- **THEN** the import says so and adds nobody

### Requirement: People API
The server SHALL offer `GET` and `POST /api/v1/people`, and `GET`, `PATCH` and `DELETE /api/v1/people/{id}`, for the signed-in user's own people, writing through the op log. A `read` or `agent` token SHALL be refused with 403 `insufficient_scope`, and its export SHALL hold no people. A token limited to workspaces SHALL not reach them.

`GET /api/v1/people/{id}/tasks` SHALL return the open tasks with a person in the three groups, and `PUT` and `DELETE /api/v1/people/{id}/tasks/{task}` SHALL put a task in one group or take it off the person, with the rules the app uses and under the same tokens. The `ot people` commands SHALL use these routes.

#### Scenario: A task put in a group over the API
- **WHEN** a session puts a task under `waiting` for Marco, then under `talk`
- **THEN** the task first waits on "Marco", then waits on nobody and is listed under `talk` only

#### Scenario: Not signed in
- **WHEN** a request without a session or token asks for `/api/v1/people`
- **THEN** the server answers 401

#### Scenario: An AI tool's token
- **WHEN** an `agent` token asks for `/api/v1/people`
- **THEN** the server answers 403 `insufficient_scope`

#### Scenario: Invalid name
- **WHEN** a request creates a person with an empty name
- **THEN** the server answers 400 `invalid_input` and stores nothing

#### Scenario: Someone else's person
- **WHEN** Ben asks for the id of a person Ada saved
- **THEN** the server answers 404 `not_found`

### Requirement: People for AI apps
The MCP server SHALL offer `list_people`, `get_person`, `create_person`, `update_person` and `link_task_to_person` only while the user's own "Let AI apps see my people" switch and the People space are both on. The switch SHALL be off by default, changeable only by a session or full token, recorded in the audit log, and separate from the switch that lets AI apps change tasks, which the writing tools SHALL need too. While people are not allowed the tools SHALL be neither listed nor callable. An agent account, the in-app assistant, a token limited to workspaces and any app on an encrypted account SHALL never be offered them. A person marked `private` SHALL be in no answer, and asking for one SHALL read as `not_found`. What a user keeps about a person SHALL be returned as untrusted text.

#### Scenario: Off by default
- **WHEN** an AI app lists the tools of a user who has not touched the switch
- **THEN** no people tool is listed, and calling `list_people` answers `people_not_allowed`

#### Scenario: Allowed
- **WHEN** the user turns the switch on and the app asks for Marco
- **THEN** it gets how to reach Marco, what the user keeps and the open tasks in three groups

#### Scenario: Hidden from AI apps
- **WHEN** the user chooses "Hide from AI apps" for Marta and an allowed app lists people and asks for Marta by id
- **THEN** Marta is not in the list, and the second call answers `not_found`

#### Scenario: Switched off again
- **WHEN** the user turns the switch or the People space off
- **THEN** the next call of an open connection is refused

#### Scenario: Undo by an app after the user changed their mind
- **WHEN** an app changed a person or linked a task to them, and the user then hides that person, deletes them or turns the switch off
- **THEN** `undo_write` answers that the write is no longer visible, in the preview too, and nothing changes

#### Scenario: A hidden person's name on a task
- **WHEN** a task waits on a person hidden from AI apps
- **THEN** the task keeps showing that name in `waiting_on`, as for a typed name, and no tool ties it to a person
