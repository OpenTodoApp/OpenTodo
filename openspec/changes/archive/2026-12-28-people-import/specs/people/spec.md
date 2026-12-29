# people Specification (delta)

## ADDED Requirements

### Requirement: Import from OpenTodo People
**Import contacts** SHALL read the JSON file the standalone OpenTodo People exports, of at most 50 MB and 5,000 people, on the device, show who is in it with everybody not yet in People chosen, and say that the diary and photos are not brought when the file has any. Importing SHALL store, for each person chosen: name, nickname, ways, about, what to remember, dates, gift ideas, place, time zone, own details, pinned, hidden from AI apps, the day last in touch and the day before which not to ask; the circles they are in, made with their rhythm and colour when none has that name; the ties to others chosen or already here; and what is open with them as tasks in the matching group, a task already on the device being linked instead of made again. A person archived or who has died SHALL be in no circle, and the days of one who has died SHALL be kept as details. A person with a remark marked private SHALL be hidden from AI apps, and such a remark that is still open SHALL be kept under what to remember instead of becoming a task. The whole import SHALL be one step of Undo. A person imported from the same file before and still kept SHALL be marked **Already in People** and not changed; when that is everybody, the dialog SHALL say so. Values that are of another type, unknown or over a limit SHALL be left out or cut and SHALL never stop the import; a file that is not such an export SHALL be refused with a sentence. Nothing SHALL be sent anywhere but as the user's own changes.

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

### Requirement: More kinds of tie
Beside the kinds of **Ties**, `spouse`, `ex`, `cousin` and `housemate` SHALL be known words that read the same from both sides, and `grandparent` and `grandchild`, `auntuncle` and `niecenephew`, `mentor` and `mentee` SHALL turn over, in the app, the API, the CLI and the people tools, each translated in the app's languages.

#### Scenario: Grandmother
- **WHEN** the user says that Ada is Leo's grandparent
- **THEN** Ada's page shows Leo as her grandchild
