# people Specification Delta

## ADDED Requirements

### Requirement: Moments
The system SHALL store personal `moment` entities: a day, a kind (`together`, `call` or `message`), a text, a place and the people who were in it. A new moment SHALL need a day that is not in the future and at least one person. Text and place are content. Moments SHALL work offline, sync to the author's devices only, converge per field by last-writer-wins, be encrypted under end-to-end encryption and be in the JSON export, which restores them. Adding, changing and deleting one SHALL each be one step of undo history.

#### Scenario: Kept offline
- **WHEN** Ada, offline, keeps "Sunday lunch" with Giulia and Mum and reconnects
- **THEN** the moment is on Ada's other devices and on nobody else's

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption keeps a moment
- **THEN** the server stores its text and place as ciphertext

#### Scenario: A person is deleted
- **WHEN** the user deletes a person who is in a moment
- **THEN** the moment stays in the diary, without them

### Requirement: Diary
While People is on, the People space SHALL have a diary at `/people/diary`: every moment by month, the newest day first, each with its day, kind, place, text and people, whose names open their pages. A moment's words SHALL open it for changing or deleting. Moments of this day in earlier years SHALL stand on top.

#### Scenario: A year ago today
- **WHEN** a moment was kept on 28 December 2025 and today is 28 December 2026
- **THEN** the diary opens with it, saying it was a year ago

#### Scenario: Nothing kept yet
- **WHEN** the user opens the diary without any moment
- **THEN** it offers to keep one

### Requirement: A person's story
A person's page SHALL show the moments with them as **Story**, beside **Open**, in the order of the diary, and SHALL offer to keep one with them already chosen.

#### Scenario: Before a call
- **WHEN** the user opens Marta's page and chooses Story
- **THEN** the last moment with Marta is first

### Requirement: Moments API
The server SHALL offer `GET` and `POST /api/v1/moments`, and `GET`, `PATCH` and `DELETE /api/v1/moments/{id}`, under the token rules of the People API, writing through the op log. Creating one without a valid day or without a person, or with an unknown kind, SHALL answer 400 `invalid_input` and store nothing; so SHALL a person the user does not have. `ot people diary` SHALL list moments, `ot people moment` SHALL keep one and `ot people forget` SHALL delete one.

#### Scenario: Not signed in
- **WHEN** a request without a session or token asks for `/api/v1/moments`
- **THEN** the server answers 401

#### Scenario: An AI tool's token
- **WHEN** an `agent` token asks for `/api/v1/moments`
- **THEN** the server answers 403 `insufficient_scope`, and its export holds no moments

#### Scenario: Somebody else's person
- **WHEN** Ben keeps a moment with the id of a person Ada saved
- **THEN** the server answers 400 `invalid_input` and stores nothing

### Requirement: Moments for AI apps
The MCP server SHALL offer `list_moments` and `create_moment` under the rules of the people tools. A moment with a person hidden from AI apps, or since deleted, SHALL be in no answer, and `create_moment` with one SHALL read as `not_found`. Text and place SHALL be returned as untrusted text.

#### Scenario: Not allowed
- **WHEN** the user has not let AI apps see their people
- **THEN** neither tool is listed, and calling one answers `people_not_allowed`

#### Scenario: Somebody hidden was there
- **WHEN** a moment is with Giulia and with Marta, and Marta is hidden from AI apps
- **THEN** `list_moments` leaves it out, also when asked for Giulia's
