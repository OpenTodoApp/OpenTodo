# people Specification Delta

## ADDED Requirements

### Requirement: Dates and gift ideas
A person SHALL have up to 20 dates that come round every year, each a birthday or a day with a label of 1 to 40 characters, with or without a year, and a text of gift ideas. Both are content. The person's page SHALL list the dates by which comes next, with how far off one of the next 30 days is and, when the year is known, how many years it makes. A birthday on 29 February SHALL be on the 28th in a year without one. Importing contacts SHALL bring their birthday.

#### Scenario: A birthday without a year
- **WHEN** the user saves 5 January without a year for Marta
- **THEN** her page shows the day and no age

#### Scenario: From an address book
- **WHEN** an imported contact has the birthday 1986-01-05
- **THEN** the saved person has it

#### Scenario: Encrypted account
- **WHEN** an account with end-to-end encryption saves a date and a gift idea
- **THEN** the server stores both as ciphertext

### Requirement: Circles
The system SHALL store personal `circle` entities with a name of 1 to 80 characters, which is content, a colour and optionally a rhythm in days. A person MAY be in several. Circles SHALL work offline, sync to the author's devices only, converge per field by last-writer-wins and be in the JSON export, which restores them. The People page SHALL show people by circle on request. Deleting a circle SHALL keep its people.

#### Scenario: Two circles
- **WHEN** Giulia is in Family, every week, and in Work, without a rhythm
- **THEN** both circles show her and her rhythm is a week

#### Scenario: A circle is deleted
- **WHEN** the user deletes Family
- **THEN** its people stay in People, and none has its rhythm

### Requirement: Time to hear from someone
The system SHALL store the day the user last heard from a person, set to today with one action that can be undone. A person SHALL be due when the shortest rhythm of their circles has passed since that day, or since they were added when there is none. "Not now" SHALL keep a person from being due for seven days. The rule SHALL give the same people on every device, in the API's tools and in the terminal.

#### Scenario: A week has passed
- **WHEN** Mum is in a weekly circle and was last heard from seven days ago
- **THEN** she is due

#### Scenario: Just added
- **WHEN** a person is put in a weekly circle on the day they are added
- **THEN** they are not due for seven days

#### Scenario: No rhythm
- **WHEN** none of a person's circles has a rhythm
- **THEN** they are never due

### Requirement: People in Today
While People is on, Today SHALL show the people who have a date today, and up to three people who are due, the longest over their rhythm first. A due person's action SHALL mark them as heard from today and take them out of Today. Without anybody Today SHALL be as it was. OpenTodo SHALL send no notification about people.

#### Scenario: A birthday
- **WHEN** Marta was born on 28 December 1985 and today is 28 December 2026
- **THEN** Today shows Marta and that she turns 41

#### Scenario: Heard from
- **WHEN** the user marks Priya as heard from in Today
- **THEN** she leaves Today, and Undo brings her back

#### Scenario: People off
- **WHEN** the user turns People off
- **THEN** Today shows nobody

### Requirement: Circles API
The server SHALL offer `GET` and `POST /api/v1/circles`, and `GET`, `PATCH` and `DELETE /api/v1/circles/{id}`, under the token rules of the People API, writing through the op log. Creating one without a name SHALL answer 400 `invalid_input`, and so SHALL putting a person in a circle the user does not have. The `ot people` commands SHALL list, make, change and delete circles, set a person's dates, gift ideas and circles, mark somebody as heard from, and list who is due and which dates come next.

#### Scenario: Not signed in
- **WHEN** a request without a session or token asks for `/api/v1/circles`
- **THEN** the server answers 401

#### Scenario: An AI tool's token
- **WHEN** an `agent` token asks for `/api/v1/circles`
- **THEN** the server answers 403 `insufficient_scope`, and its export holds no circles

#### Scenario: Somebody else's circle
- **WHEN** Ben puts a person in a circle Ada made
- **THEN** the server answers 400 `invalid_input` and stores nothing

### Requirement: Being in touch for AI apps
Under the rules of the people tools, `get_person` SHALL return a person's dates, gift ideas, circles and the day last heard from, `list_people` SHALL list on request only those who are due, and `create_person` and `update_person` SHALL write the same fields. Names, dates and gift ideas SHALL be untrusted text. A circle with nobody an AI app may see in it, an empty one included, SHALL be in no answer, and naming it SHALL read as `not_found`.

#### Scenario: Who should I call
- **WHEN** an allowed app lists the people who are due
- **THEN** it gets them in the order of Today, without anybody hidden from AI apps

#### Scenario: A hidden circle
- **WHEN** the only person in a circle is hidden from AI apps
- **THEN** no answer names the circle
