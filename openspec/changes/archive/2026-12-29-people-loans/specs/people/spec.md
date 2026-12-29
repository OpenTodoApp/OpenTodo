## MODIFIED Requirements

### Requirement: Links between people and tasks
The system SHALL store personal `person_link` entities joining a person and a task as `waiting`, `talk`, `about`, `lent` or `borrowed`, at most one per pair. Links SHALL be made and removed offline, converge by last-writer-wins, and SHALL never be visible to other members of the task's project.

#### Scenario: The same link on two devices
- **WHEN** two offline devices of one user link the same person and task, and both sync
- **THEN** one link remains, with the role written last

#### Scenario: A task of a shared project
- **WHEN** Ada links a task of a project shared with Ben to a person
- **THEN** Ben's devices receive neither the person nor the link

### Requirement: What is open with a person
A person's page SHALL list the user's open tasks with them in groups: **Waiting on** (tasks waiting on them), **To talk about** and **To do**, then **Lent** and **Borrowed** while they hold a task. A group without tasks SHALL not show rows. A task that waits on a name without a link SHALL count for the one person with that name or nickname, ignoring case, and for nobody when several match. A task SHALL be linked to a person, moved to another group and taken off a person from its menu, each in one step of undo history. The page SHALL work offline and reflect remote changes live.

#### Scenario: A name typed before the person was saved
- **WHEN** "Boiler quote" waits on "marco" and the user saves a person named Marco
- **THEN** "Boiler quote" is under Waiting on, on Marco's page

#### Scenario: Two people with one name
- **WHEN** two saved people are named Marco and a task waits on "Marco" without a link
- **THEN** the task is on neither page

#### Scenario: Completed on the page
- **WHEN** the user completes a task on a person's page
- **THEN** the task is completed everywhere, and Undo reopens it

### Requirement: People API
The server SHALL offer `GET` and `POST /api/v1/people`, and `GET`, `PATCH` and `DELETE /api/v1/people/{id}`, for the signed-in user's own people, writing through the op log. A `read` or `agent` token SHALL be refused with 403 `insufficient_scope`, and its export SHALL hold no people. A token limited to workspaces SHALL not reach them.

`GET /api/v1/people/{id}/tasks` SHALL return the open tasks with a person in the groups, and `PUT` and `DELETE /api/v1/people/{id}/tasks/{task}` SHALL put a task in one group or take it off the person, with the rules the app uses and under the same tokens. The `ot people` commands SHALL use these routes.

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

## ADDED Requirements

### Requirement: Lent and borrowed
A person's page SHALL add something the user lent them or borrowed from them, with what it is and, if known, the day it should be back. It SHALL become a task due that day, whose title says what it is, whom it concerns and which way it goes back, linked as `lent` or `borrowed`, in one step of undo history and offline. Completing the task SHALL take it off the page.

#### Scenario: A drill lent until Friday
- **WHEN** the user adds "Bosch drill" as lent to Marta, back by Friday
- **THEN** Marta's page lists it under Lent, as "Bosch drill", and on Friday Today shows "Bosch drill, back from Marta"

#### Scenario: It is back
- **WHEN** the user completes that task
- **THEN** Lent is no longer on her page, and Undo brings it back

#### Scenario: A device with an older version
- **WHEN** a device that does not know `lent` syncs the link
- **THEN** it shows the task everywhere but on the person's page and keeps the link
