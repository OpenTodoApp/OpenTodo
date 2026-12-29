## ADDED Requirements

### Requirement: History
A person's page SHALL list the days the user was in touch with them, the newest first, each with how it was (in person, a phone call or a message) and one line of up to 280 characters on what about, both optional. The user SHALL be able to add a day up to today, change a line and delete it, each as one step of Undo. The last day in touch SHALL always be the newest one. A last day in touch from an older app, an import or the API SHALL be in the list too, and SHALL stay when a newer day is added here. On an encrypted account how and what about SHALL be encrypted. There SHALL be no photos and no diary pages.

#### Scenario: A call last week
- **WHEN** the user adds a phone call on Monday about the boiler to Marco, last in touch in October
- **THEN** his history has Monday with its words above October, and he was last in touch on Monday

#### Scenario: The newest line is deleted
- **WHEN** the user deletes that line
- **THEN** he was last in touch in October again

#### Scenario: Said on two devices
- **WHEN** the user says In touch today on two devices that are offline
- **THEN** after both sync there is one line

### Requirement: History outside the app
The REST API SHALL read, add, change and delete the days in touch with a person, and `ot people heard` SHALL add one with how and what about, under the token rules of people. Saying the same day, how and words again SHALL make no second line.

#### Scenario: No session
- **WHEN** a request without a session or token reads or writes a history
- **THEN** it gets 401, and with a `read` or `agent` token 403

#### Scenario: Somebody else's person
- **WHEN** a user asks for the history of a person another account keeps
- **THEN** the answer is 404

#### Scenario: Refused values
- **WHEN** a day is in the future, how is not one of the three, or the words are more than one line of 280 characters
- **THEN** the answer is 400 `invalid_input` and nothing changes

#### Scenario: An encrypted account
- **WHEN** a request gives how or what about on an end-to-end encrypted account
- **THEN** it gets 409 `encryption_enabled`, and a day alone is noted

## MODIFIED Requirements

### Requirement: Time to hear from someone
The day the user last heard from a person SHALL be the newest day of their history; one action that can be undone SHALL add today to it. A person SHALL have the shortest rhythm of their circles, unless the user gives them a rhythm of their own, which wins whether shorter or longer, or says never. A person SHALL be due when their rhythm has passed since that day, or since they were added when there is none. The user SHALL be able to pause a person until tomorrow, for a week, for a month or until a day they choose, and to end the pause; a paused person SHALL not be due before that day, and their page SHALL say until when. A rhythm and a pause SHALL each be one step of Undo. The rule SHALL give the same people on every device, in the API's tools and in the terminal.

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

### Requirement: After a meeting
Once an event of today has begun, its details SHALL offer to note that the user was in touch with each person, unless that is noted already, with Undo. For an event with a time that ended today or yesterday, Today SHALL ask once for the event whether the user met the people in it, for at most three events at a time, and SHALL ask nothing about somebody archived or dead, or already answered for that event. A yes SHALL add a line to the history of each, in person and with the event's title, as one step of Undo; before saying it the user SHALL be able to change the words and leave somebody out. A no SHALL write no line, and either answer SHALL end the question on every device. OpenTodo SHALL never note it by itself. While Notes is on, the details SHALL offer a new note named after the event and its day that links to each person in it.

#### Scenario: They met
- **WHEN** lunch began an hour ago and the user marks Marta as in touch
- **THEN** her page says today, and the offer is gone

#### Scenario: Notes for the next time
- **WHEN** the user takes notes in "Lunch with Marta" and opens another event with her a month later
- **THEN** its details list that note

#### Scenario: Did you meet
- **WHEN** Lunch with Marta is over and the user says yes in Today
- **THEN** her history has today, in person, "Lunch with Marta", and the question is gone

#### Scenario: Not met
- **WHEN** the user says no
- **THEN** no history changes and no device asks about that event again

#### Scenario: No answer
- **WHEN** the user leaves the question until the day after next
- **THEN** it is gone and nothing was noted

### Requirement: Merging two people
Merging SHALL keep the person the user chose with their name and id, and give them everything kept about the other, their tasks by group, their ties and their history, losing nothing of either; it SHALL be one step of undo history. Links to the other in notes SHALL lead to the person kept, whose page SHALL list those notes. When the two together pass a person's limits, nothing SHALL be merged and the user SHALL be told.

#### Scenario: Tasks and ties
- **WHEN** Marta F., on whom two tasks wait and who is tied to her mother, is merged into Marta Ferri
- **THEN** the two tasks and the tie are on Marta Ferri's page and Marta F. is gone

#### Scenario: Undone
- **WHEN** the user undoes a merge
- **THEN** both people are back with their own tasks, ties and details

#### Scenario: A link in a note
- **WHEN** a note links to Marta F. and she is merged into Marta Ferri
- **THEN** the link reads Marta Ferri and opens her page

### Requirement: Being in touch for AI apps
Under the rules of the people tools, `get_person` SHALL return a person's dates, gift ideas, circles, the day last heard from, the 20 newest days of their history, how often to hear from them and any pause, `list_people` SHALL list on request only those who are due, and `create_person` and `update_person` SHALL write the same fields but the history, to which `note_in_touch` SHALL add a day. Names, dates, gift ideas and what a day was about SHALL be untrusted text. A circle with nobody an AI app may see in it, an empty one included, SHALL be in no answer, and naming it SHALL read as `not_found`.

#### Scenario: Who should I call
- **WHEN** an allowed app lists the people who are due
- **THEN** it gets them in the order of Today, without anybody hidden from AI apps

#### Scenario: A hidden circle
- **WHEN** the only person in a circle is hidden from AI apps
- **THEN** no answer names the circle

#### Scenario: Noted by an app
- **WHEN** an allowed app notes a phone call with Marta yesterday, twice with the same words
- **THEN** her history has one line for it

#### Scenario: A hidden person
- **WHEN** an app notes a day in touch with somebody hidden from AI apps
- **THEN** it gets `not_found` and nothing changes
