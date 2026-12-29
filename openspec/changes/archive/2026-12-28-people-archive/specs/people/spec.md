# people Specification (delta)

## ADDED Requirements

### Requirement: Archived people
The user SHALL be able to archive a person and bring them back, each one step of Undo. An archived person SHALL keep everything, and SHALL be in none of the lists, Orbit, Today, the pickers and the suggested duplicates. People SHALL list the archived apart on request and find them in a search, and wherever they are already named the name SHALL still lead to their page.

#### Scenario: An old colleague
- **WHEN** the user archives Lena, who is pinned and in Work
- **THEN** neither the sidebar, Everyone, Circles nor Orbit shows her, and she is under Archived

#### Scenario: Back again
- **WHEN** the user unarchives Lena
- **THEN** she is pinned and in Work as before

### Requirement: People who have died
A person SHALL be able to hold when they died: a day, a year, or only that they did, encrypted under end-to-end encryption. From then on none of their days SHALL come round and they SHALL never be due, in the app, the API's tools and the terminal. They SHALL stay in People, with their days on their page.

#### Scenario: A birthday
- **WHEN** the user notes that Grandpa died in 2021 and his birthday is today
- **THEN** Today does not name him, and his page shows the birthday and that he died in 2021

#### Scenario: A day still to come
- **WHEN** the user types a day after today
- **THEN** it cannot be saved

### Requirement: Archived and dead outside the app
The API SHALL store `archived` and `died_on` and SHALL answer 400 `invalid_input` for a `died_on` that is no day, year, `yes` or empty text. `ot people` SHALL list who is not archived, and the archived on request, archive a person, bring them back, and set when somebody died. For an allowed AI app `list_people` SHALL do the same, and a day of somebody away SHALL carry no next time.

#### Scenario: An assistant asks for birthdays
- **WHEN** an allowed app lists people and Grandpa has died
- **THEN** he is there with when he died and without a birthday coming up

## MODIFIED Requirements

### Requirement: Import from OpenTodo People
**Import contacts** SHALL read the JSON file the standalone OpenTodo People exports, of at most 50 MB and 5,000 people, on the device, show who is in it with everybody not yet in People chosen, and say that the diary and photos are not brought when the file has any. Importing SHALL store, for each person chosen: name, nickname, ways, about, what to remember, dates, gift ideas, place, time zone, own details, pinned, hidden from AI apps, the day last in touch and the day before which not to ask; the circles they are in, made with their rhythm and colour when none has that name; a rhythm of their own that is shorter than those of their circles; the ties to others chosen or already here; and what is open with them as tasks in the matching group, a task already on the device being linked instead of made again. A person archived there SHALL be archived here, and one who has died SHALL keep the day they died. A person with a remark marked private SHALL be hidden from AI apps, and such a remark that is still open SHALL be kept under what to remember instead of becoming a task. The whole import SHALL be one step of Undo. A person imported from the same file before and still kept SHALL be marked **Already in People** and not changed; when that is everybody, the dialog SHALL say so. Values that are of another type, unknown or over a limit SHALL be left out or cut and SHALL never stop the import; a file that is not such an export SHALL be refused with a sentence. Nothing SHALL be sent anywhere but as the user's own changes.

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
- **THEN** they are in People with the birthday, the circle and when they died, and neither Today nor Orbit names them

#### Scenario: Private remark
- **WHEN** a person in the file has one remark marked private
- **THEN** that person is hidden from AI apps

#### Scenario: Another file
- **WHEN** the user chooses a JSON file that is not an export of OpenTodo People
- **THEN** the dialog says so and nothing is stored
