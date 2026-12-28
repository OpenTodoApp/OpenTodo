# people Specification (delta)

## MODIFIED Requirements

### Requirement: Time to hear from someone
The system SHALL store the day the user last heard from a person, set to today with one action that can be undone. A person SHALL have the shortest rhythm of their circles, unless the user gives them a rhythm of their own, which wins whether shorter or longer, or says never. A person SHALL be due when their rhythm has passed since that day, or since they were added when there is none. The user SHALL be able to pause a person until tomorrow, for a week, for a month or until a day they choose, and to end the pause; a paused person SHALL not be due before that day, and their page SHALL say until when. A rhythm and a pause SHALL each be one step of Undo. The rule SHALL give the same people on every device, in the API's tools and in the terminal.

#### Scenario: A week has passed
- **WHEN** Mum is in a weekly circle and was last heard from seven days ago
- **THEN** she is due

#### Scenario: Just added
- **WHEN** a person is put in a weekly circle on the day they are added
- **THEN** they are not due for seven days

#### Scenario: No rhythm
- **WHEN** a person has no rhythm of their own and none of their circles has one
- **THEN** they are never due

#### Scenario: A rhythm of their own
- **WHEN** Tom is in Family, every week, and the user sets him to every month
- **THEN** he is due after 30 days, and the rest of Family after seven

#### Scenario: Never
- **WHEN** the user chooses No rhythm for somebody in a weekly circle
- **THEN** they are never due and not in Orbit

#### Scenario: Paused until a date
- **WHEN** the user pauses Mum until 1 March
- **THEN** neither Today, the terminal nor an allowed app names her as due before 1 March

### Requirement: Import from OpenTodo People
**Import contacts** SHALL read the JSON file the standalone OpenTodo People exports, of at most 50 MB and 5,000 people, on the device, show who is in it with everybody not yet in People chosen, and say that the diary and photos are not brought when the file has any. Importing SHALL store, for each person chosen: name, nickname, ways, about, what to remember, dates, gift ideas, place, time zone, own details, pinned, hidden from AI apps, the day last in touch and the day before which not to ask; the circles they are in, made with their rhythm and colour when none has that name; a rhythm of their own that is shorter than those of their circles; the ties to others chosen or already here; and what is open with them as tasks in the matching group, a task already on the device being linked instead of made again. A person archived or who has died SHALL be in no circle, and the days of one who has died SHALL be kept as details. A person with a remark marked private SHALL be hidden from AI apps, and such a remark that is still open SHALL be kept under what to remember instead of becoming a task. The whole import SHALL be one step of Undo. A person imported from the same file before and still kept SHALL be marked **Already in People** and not changed; when that is everybody, the dialog SHALL say so. Values that are of another type, unknown or over a limit SHALL be left out or cut and SHALL never stop the import; a file that is not such an export SHALL be refused with a sentence. Nothing SHALL be sent anywhere but as the user's own changes.

#### Scenario: Move everything
- **WHEN** the user imports a file with Marta, in "Close friends" every 30 days, tied to Tom as her partner, with "The jazz festival" to bring up
- **THEN** both people are in People, the circle exists with its rhythm, Tom is Marta's partner on her page and she his, and "The jazz festival" is under To talk about on her page and in the Inbox

#### Scenario: One undo
- **WHEN** the user presses Undo after the import
- **THEN** the people, circles, ties and tasks it made are gone

#### Scenario: Same file again
- **WHEN** the user imports the same file a second time
- **THEN** everybody is marked Already in People, nobody is chosen, and nothing changes

#### Scenario: Somebody who has died
- **WHEN** the file holds a person who has died, with a birthday and a circle
- **THEN** they are in People with the birthday as a detail and in no circle, and neither Today nor Orbit names them

#### Scenario: Private remark
- **WHEN** a person in the file has one remark marked private
- **THEN** that person is hidden from AI apps

#### Scenario: Another file
- **WHEN** the user chooses a JSON file that is not an export of OpenTodo People
- **THEN** the dialog says so and nothing is stored

### Requirement: Being in touch for AI apps
Under the rules of the people tools, `get_person` SHALL return a person's dates, gift ideas, circles, the day last heard from, how often to hear from them and any pause, `list_people` SHALL list on request only those who are due, and `create_person` and `update_person` SHALL write the same fields. Names, dates and gift ideas SHALL be untrusted text. A circle with nobody an AI app may see in it, an empty one included, SHALL be in no answer, and naming it SHALL read as `not_found`.

#### Scenario: Who should I call
- **WHEN** an allowed app lists the people who are due
- **THEN** it gets them in the order of Today, without anybody hidden from AI apps

#### Scenario: A hidden circle
- **WHEN** the only person in a circle is hidden from AI apps
- **THEN** no answer names the circle

### Requirement: Circles API
The server SHALL offer `GET` and `POST /api/v1/circles`, and `GET`, `PATCH` and `DELETE /api/v1/circles/{id}`, under the token rules of the People API, writing through the op log. Creating one without a name SHALL answer 400 `invalid_input`, and so SHALL putting a person in a circle the user does not have or giving them a rhythm that is not a whole number of days from 0 to 3650. The `ot people` commands SHALL list, make, change and delete circles, set a person's dates, gift ideas and circles, mark somebody as heard from, set or take away a rhythm of their own, pause them and end the pause, and list who is due and which dates come next.

#### Scenario: Not signed in
- **WHEN** a request without a session or token asks for `/api/v1/circles`
- **THEN** the server answers 401

#### Scenario: An AI tool's token
- **WHEN** an `agent` token asks for `/api/v1/circles`
- **THEN** the server answers 403 `insufficient_scope`, and its export holds no circles

#### Scenario: Somebody else's circle
- **WHEN** Ben puts a person in a circle Ada made
- **THEN** the server answers 400 `invalid_input` and stores nothing
