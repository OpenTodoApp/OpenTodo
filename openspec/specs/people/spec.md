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
The system SHALL store personal `person_link` entities joining a person and a task as `waiting`, `talk`, `about`, `lent` or `borrowed`, at most one per pair. Links SHALL be made and removed offline, converge by last-writer-wins, and SHALL never be visible to other members of the task's project.

#### Scenario: The same link on two devices
- **WHEN** two offline devices of one user link the same person and task, and both sync
- **THEN** one link remains, with the role written last

#### Scenario: A task of a shared project
- **WHEN** Ada links a task of a project shared with Ben to a person
- **THEN** Ben's devices receive neither the person nor the link

### Requirement: What is open with a person
A person's page SHALL list the user's open tasks with them in groups: **Waiting on** (tasks waiting on them), **To talk about** and **To do**, then **Lent** and **Borrowed** while they hold a task. A group SHALL be shown while it holds a task or one is being added to it, and the page SHALL say so when nothing is open. A task that waits on a name without a link SHALL count for the one person with that name or nickname, ignoring case, and for nobody when several match. A task SHALL be linked to a person, moved to another group and taken off a person from its menu, each in one step of undo history. The page SHALL work offline and reflect remote changes live.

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
The People space SHALL import a vCard file of at most 50 MB and 5,000 cards, read on the device, by showing the people found and importing only those the user chose. A card of a saved person SHALL be marked as already there, or show what changed (see "Importing contacts again"), and be left out of choosing everybody to add. Import SHALL work offline and SHALL be undone as one step.

#### Scenario: Choosing who comes across
- **WHEN** a user opens a file of 300 cards and chooses 4
- **THEN** 4 people are added, and the other 296 are neither stored nor sent to the server

#### Scenario: Not a vCard file
- **WHEN** a user opens a file without any card
- **THEN** the import says so and adds nobody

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

### Requirement: People in a calendar event
While People is on, the details of a calendar event SHALL list the saved people who are in it, each with their name as a link to their page, what is good to know before meeting them, and their open tasks, in the order of their page, at most three and then how many more. A person is in an event when a guest has one of their email addresses, whatever its case; else when a guest has their name or nickname, whatever its case; and, for an event without guests only, when their name or nickname stands in the title as whole words with the same case. What fits two people SHALL match neither. The match SHALL happen on the device, so it works offline and on an encrypted account.

#### Scenario: A guest by address
- **WHEN** an event has the guest `Marco.B@Example.org` and the saved Marco Bianchi has the email `marco.b@example.org`
- **THEN** the event's details show Marco Bianchi with his open tasks

#### Scenario: A private appointment
- **WHEN** an event without guests is called "Lunch with Marco" and one person has the nickname Marco
- **THEN** the event's details show that person

#### Scenario: Two people fit
- **WHEN** two saved people have the nickname Marco
- **THEN** "Lunch with Marco" shows neither

#### Scenario: Nobody saved
- **WHEN** no guest of an event is a saved person
- **THEN** its details are as they were, and no guest is listed

### Requirement: Next meetings with a person
A person's page SHALL list in Details up to three next events they are in, from the calendars this device already has, the soonest first; without one it SHALL show nothing about meetings. `ot people show` SHALL list the same from the next 30 days.

#### Scenario: A meeting on Thursday
- **WHEN** an event on Thursday at 10:00 has Marco as a guest
- **THEN** Marco's page shows its title, day and time in Details

#### Scenario: Already over
- **WHEN** the only event with Marco ended an hour ago
- **THEN** the page shows no meeting

### Requirement: People in events for AI apps
`list_calendar_events` SHALL add the saved people in an event as `people`, each with an id and a name as untrusted text, only for an app the user lets see their people, while People is on, and never a person hidden from AI apps. The guests themselves SHALL never be in its answer.

#### Scenario: Allowed
- **WHEN** the user lets AI apps see their people and an app lists the events
- **THEN** an event with Marco has `people` with his id and name, and no address of anybody

#### Scenario: Not allowed
- **WHEN** the switch is off
- **THEN** no event has `people`

#### Scenario: Hidden from AI apps
- **WHEN** Marco is hidden from AI apps
- **THEN** no event names him in `people`

### Requirement: Importing contacts again
When contacts from a file or an address book are of people already saved, the import SHALL show what each contact has that the saved person has not or has otherwise, and SHALL change only what the user chose, with nothing chosen at the start and one undo for the whole import. It SHALL recognise a person by name with a number or email address in common, by name alone when one person and one contact have it, and by a number or email address in common when the names fit. It SHALL never remove what the contact lacks, nor touch notes already written. Somebody recognised by name alone SHALL still be addable as another person.

#### Scenario: A changed number
- **WHEN** Marta Ferri's only mobile number changed in Google and the user imports the file again
- **THEN** the import shows the new number and the one it takes the place of, and choosing it changes her number, not her notes, tasks or circles

#### Scenario: A changed surname
- **WHEN** a contact has Marta's number and the name Marta Bianchi
- **THEN** the import offers the new name for Marta Ferri, and nobody is added

#### Scenario: Typed here
- **WHEN** a saved person has an email address their contact lacks
- **THEN** the import does not mention it, and it stays

#### Scenario: A family's landline
- **WHEN** Luca Bianchi's contact has the number saved for Anna Bianchi
- **THEN** Luca is somebody new

#### Scenario: Another person of the same name
- **WHEN** a contact has the name of a saved person and nothing else in common
- **THEN** the user can take over the changes or add them as another person

### Requirement: Import from an address book
While calendar sync is enabled on the server, the People space SHALL import from a CardDAV address book: one of an account the user connected in calendar sync, or one given by address, username and app password. It SHALL show the people found and save only those the user chose, with the choice, marking and undo of a file import. The server SHALL keep neither the contacts nor a password given for it, and SHALL never write to an address book. At most 5,000 contacts are read; a larger address book is refused.

#### Scenario: From iCloud
- **WHEN** a user with a connected iCloud calendar chooses that account in the import
- **THEN** their iCloud contacts are listed, nobody is chosen, and after choosing two only those two are saved

#### Scenario: Wrong app password
- **WHEN** the address book's server refuses the username or password
- **THEN** the import says so, and nothing is saved

#### Scenario: Calendar sync off
- **WHEN** the owner has not enabled calendar sync
- **THEN** the import offers the file only, and the route answers 404

### Requirement: Address book API
`POST /api/v1/people/contacts` SHALL answer the contacts of an address book. It SHALL need a recently confirmed session or a full-access token without a workspace limit, SHALL read a stored calendar account only for a session, and SHALL refuse private network addresses unless the owner allows them.

#### Scenario: Not signed in
- **WHEN** the route is called without credentials
- **THEN** it answers 401

#### Scenario: A token and a stored account
- **WHEN** a full-access token asks for the contacts of a connected calendar account
- **THEN** it answers 403 `session_required` and calls no server

#### Scenario: Someone else's account
- **WHEN** a user names another user's calendar account
- **THEN** it answers 404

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

### Requirement: People in Today
While People is on, Today SHALL show the people who have a date today, and up to three people who are due, the longest over their rhythm first. A due person with open tasks under To talk about SHALL show the first of them instead of how long it has been, and how many more there are. A due person's action SHALL mark them as heard from today and take them out of Today. Without anybody Today SHALL be as it was. OpenTodo SHALL send no notification about people but the reminders of dates the user set.

#### Scenario: A birthday
- **WHEN** Marta was born on 28 December 1985 and today is 28 December 2026
- **THEN** Today shows Marta and that she turns 41

#### Scenario: Heard from
- **WHEN** the user marks Priya as heard from in Today
- **THEN** she leaves Today, and Undo brings her back

#### Scenario: People off
- **WHEN** the user turns People off
- **THEN** Today shows nobody

#### Scenario: Something to talk about
- **WHEN** Marta is due and "Ask how the move went" and one more task are open under To talk about
- **THEN** Today shows Marta with "Ask how the move went" and +1 instead of how long it has been, and once that task is done, the next one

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

### Requirement: Orbit
People SHALL show on request everyone who has a rhythm around the user, on the ring of how often they want to hear from them, further out the longer it has been once that time has passed, and never as far as the next ring. The people of a ring SHALL be spread evenly around it, each ring turned against the one inside it, and the same people SHALL be in the same places each time. On a narrow page the picture SHALL have only the rings somebody is on, and on each as many faces as fit without covering one another or a ring's name, those the user has not been in touch with for longest, and say how many more there are; choosing a ring SHALL list its people, and choosing it again everybody. The picture SHALL be limited to one circle on request, SHALL open a person from their face by pointer and keyboard, and SHALL have the same people as a list, the longest over their rhythm first. It SHALL show no score and call nobody late.

#### Scenario: Two rhythms
- **WHEN** Mum is in a weekly circle and Lena in a yearly one
- **THEN** Mum is on the inner ring and Lena on the outer one

#### Scenario: Nobody has a rhythm
- **WHEN** no circle has a rhythm
- **THEN** the page says so and offers to make a circle

#### Scenario: A full ring
- **WHEN** 300 people share one rhythm
- **THEN** no face covers another and the list has everyone

#### Scenario: A few people
- **WHEN** two people are on each of the two inner rings
- **THEN** they stand on more than one side of the user

#### Scenario: A ring on a phone
- **WHEN** nine people are on the ring of every month on a phone
- **THEN** the ring shows some of their faces and the number of the others, and choosing the ring lists all nine

### Requirement: Places
A person SHALL have a place where they live, of at most 120 characters, and optionally a time zone; both are content. People SHALL be shown by place on request, the places with most people first, and with the time it is there when a time zone is known; those with no place SHALL come last. Each person SHALL stand there as in the list of people. No request SHALL leave the device for it.

#### Scenario: The same town
- **WHEN** two people live in "Lisbon" and "lisbon"
- **THEN** they are under one place

### Requirement: Ties
The system SHALL store what one saved person is to another as a personal entity whose kind is content, a known one or a word of 1 to 40 characters. Both their pages SHALL show it, each from its own side. A tie SHALL be between two different people, who have one between them. Deleting a person SHALL hide their ties and restoring them SHALL bring the ties back.

#### Scenario: A parent
- **WHEN** the user says that Mum is the parent of Giulia
- **THEN** Giulia's page lists Mum as parent and Mum's page lists Giulia as child

#### Scenario: Two devices
- **WHEN** two offline devices each tie somebody to Marta
- **THEN** after they sync her page has both ties

### Requirement: Details of one's own
A person SHALL have up to 30 details, each a label of 1 to 40 characters and a value of 1 to 500, both content. The form SHALL suggest the labels used on other people.

#### Scenario: A label used before
- **WHEN** Marta has "Shoe size" and the user adds a detail to Tom
- **THEN** "Shoe size" is offered

### Requirement: Orbit outside the app
Under the token rules of the People API, `/api/v1/people` SHALL read and write the place, time zone and details, and `GET /api/v1/people/{id}/ties` and `PUT` and `DELETE /api/v1/people/{id}/ties/{other}` SHALL list, set and remove ties. The `ot people` commands SHALL do the same. Under the rules of the people tools, `get_person` SHALL return them as untrusted text, `create_person`, `update_person` and `tie_people` SHALL write them, and a tie with a person hidden from AI apps SHALL be in no answer.

#### Scenario: Somebody else's person
- **WHEN** Ben ties a person to one Ada keeps
- **THEN** the server answers 404 `not_found` and stores nothing

#### Scenario: An agent token
- **WHEN** an `agent` token asks for a person's ties
- **THEN** the server answers 403 `insufficient_scope`

#### Scenario: A hidden brother
- **WHEN** Marta's brother is hidden from AI apps and an app reads Marta
- **THEN** the answer names neither him nor the tie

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

### Requirement: More kinds of tie
Beside the kinds of **Ties**, `spouse`, `ex`, `cousin` and `housemate` SHALL be known words that read the same from both sides, and `grandparent` and `grandchild`, `stepparent` and `stepchild`, `godparent` and `godchild`, `auntuncle` and `niecenephew`, `mentor` and `mentee` SHALL turn over, in the app, the API, the CLI and the people tools, each translated in the app's languages.

#### Scenario: Grandmother
- **WHEN** the user says that Ada is Leo's grandparent
- **THEN** Ada's page shows Leo as her grandchild

### Requirement: The same person twice
People SHALL say when two saved people may be the same one: the same name whatever its case, accents and order, a nickname that is the other's name, a shared email address, a shared number with names that fit, or a surname one letter apart. It SHALL show the two side by side and SHALL merge them only when the user says so. When the user says they are different people, no device SHALL ask again. A person the device cannot read whole SHALL be neither suggested nor merged.

#### Scenario: The same number
- **WHEN** Marta Ferri has the number +39 333 555 0142 and Marta F. has 333 555 0142
- **THEN** People asks whether they are the same person

#### Scenario: A family's landline
- **WHEN** Anna Bianchi and Luca Bianchi have the same number
- **THEN** nothing is asked

#### Scenario: Two different people
- **WHEN** the user says two people named Dario Neri are different
- **THEN** none of the user's devices asks again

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

### Requirement: Merging outside the app
`GET /api/v1/people/same` SHALL return the pairs that may be one person and `POST /api/v1/people/{id}/merge` SHALL merge another person into one, with the rules of the app, for a session or a `full` token, and `ot people same` and `ot people merge` SHALL use them. An assistant allowed to see people SHALL get the same as `maybe_same` of `list_people` and `merge_people`, without anybody hidden from AI apps. An account with end-to-end encryption SHALL get 409 `encryption_enabled`.

#### Scenario: Merged over the API
- **WHEN** a session merges one Marco Bianchi into another
- **THEN** the answer is the person kept, with what was known about both

#### Scenario: A hidden person
- **WHEN** an assistant asks to merge somebody with a person hidden from AI apps
- **THEN** it is told `not_found` and nothing changes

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

### Requirement: Export as vCards
The user SHALL be able to save one person, or everybody not archived, as a vCard file made on the device, also offline and under end-to-end encryption, and `ot people export` SHALL write the same. A card SHALL hold the name, the nickname, the ways to reach them with their labels, and the birthday of somebody who has not died. It SHALL hold nothing else the user keeps about them, and no text SHALL be able to add a property to a card.

#### Scenario: Back again
- **WHEN** the user exports Marta and imports the file into another account
- **THEN** Marta is there with the same name, nickname, ways and birthday

#### Scenario: Passing somebody on
- **WHEN** the user exports Marta, about whom they noted a gift idea and something to remember
- **THEN** the file has neither

### Requirement: Reminders of dates
For each date of a person the user SHALL be able to choose a reminder on the day or some days before; there SHALL be none until they do. Choosing one SHALL create a task due on the next time of that day, repeating every year, with that reminder and a link to the person, as one step of Undo, also offline and under end-to-end encryption. Choosing another SHALL move the reminder of the same task, and choosing none SHALL move the task to the Trash. A reminder whose moment has passed SHALL wait for the next year.

#### Scenario: Time for a gift
- **WHEN** the user chooses a week before for Marta's birthday on 20 January
- **THEN** a task "Marta's birthday" is due on 20 January every year and its reminder comes on 13 January

#### Scenario: Too late this year
- **WHEN** the birthday is in three days and the user chooses a week before
- **THEN** nothing rings now, and after the task is done the reminder comes a week before the next one

### Requirement: Date reminders follow the person
In the app, a changed date SHALL move its task, and a date taken away, or a person archived, deleted or noted as having died, SHALL move the task to the Trash, in the same step of Undo. Merging two people SHALL keep the reminders of both.

#### Scenario: A corrected birthday
- **WHEN** the user corrects Marta's birthday from 20 January to 3 February
- **THEN** the task is due on 3 February and its reminder comes as many days before as it did

### Requirement: Date reminders outside the app
The API and `ot people remind` SHALL list, set and take off the reminders of a person's dates, and an allowed AI app SHALL be able to set one. A day the person does not have, and a number of days outside 0 to 60, SHALL be refused, and an encrypted account SHALL be answered 409 `encryption_enabled`.

#### Scenario: From the terminal
- **WHEN** the user runs `ot people remind "Marta Ferri" --before 7`
- **THEN** the app shows a week before beside Marta's birthday

### Requirement: People as an address book
While the owner allows calendar and contacts apps, the server SHALL serve a user's people who are not archived as one CardDAV address book to an app password made for contacts, and SHALL take changes from it as ops. A card SHALL hold the name, the nickname, the ways to reach them and the birthday of somebody who has not died, and SHALL hold nothing the user keeps about them otherwise. What an app wrote that OpenTodo has no place for SHALL be served back unchanged, except pictures. A stale write SHALL be refused with 412. The address book SHALL be refused to accounts with end-to-end encryption.

#### Scenario: A number changed on the phone
- **WHEN** the user changes Marta's number in the phone's contacts
- **THEN** her page in OpenTodo shows the new number, and her gift ideas and notes are as before

#### Scenario: A name changed here
- **WHEN** the user renames Marta in OpenTodo and the phone syncs
- **THEN** the phone shows the new name, and the social profile added on the phone is still there

#### Scenario: Deleted on the phone
- **WHEN** the user deletes Marta in the phone's contacts
- **THEN** she is archived in OpenTodo with everything kept, and unarchiving her brings her back to the phone

#### Scenario: Notes stay here
- **WHEN** the phone reads Marta, about whom the user noted a gift idea
- **THEN** the card does not have it

#### Scenario: Without a password
- **WHEN** the address book is requested without credentials or with an API token
- **THEN** the response is 401

#### Scenario: A group
- **WHEN** an app writes a group, or anything but one contact with a name
- **THEN** the response is 403 and nothing is written

### Requirement: Sync with phone
**Sync with phone** in the menu of People SHALL make an app password for contacts with one choice (iPhone, Android, another app), show the server, the user name and the password once with where to enter them, and list the connected ones with a way to disconnect each. For the owner it SHALL turn on the server's switch for calendar and contacts apps, having said so; a member SHALL be told to ask the owner.

#### Scenario: One tap
- **WHEN** the owner chooses iPhone while the switch is off
- **THEN** the switch is on, and the dialog shows the server, the user name and the password

#### Scenario: Encrypted account
- **WHEN** a user with end-to-end encryption opens Sync with phone
- **THEN** it says that it is not available and makes no password

### Requirement: What is good to know before a meeting
For each person in an event, its details SHALL show, each only when there is one: what to remember about them; the next of their dates within 30 days, with the gift ideas; how long ago the user was in touch; and the two newest notes that link to them. All of it SHALL come from the device, offline and on an encrypted account.

#### Scenario: Lunch with Marta
- **WHEN** Marta has something to remember, a birthday in 9 days, gift ideas and a note that links to her, and the user opens "Lunch with Marta"
- **THEN** the details show all four with her open tasks

#### Scenario: Only a name
- **WHEN** nothing but a name is kept for somebody
- **THEN** the details show only the name

### Requirement: Today's meetings with people
While People is on, Today SHALL show up to three of today's timed events with a saved person who is not archived and has not died, until each ends, the soonest first, with their faces; one SHALL open what is good to know. While Today shows the day's events, their rows SHALL carry the faces instead. An event hidden from Today SHALL not show.

#### Scenario: A lunch at one
- **WHEN** today's calendar has "Lunch with Marta" at 13:00
- **THEN** Today shows it with her face above the tasks until it ends

#### Scenario: All day
- **WHEN** an all-day event is called "Marta away"
- **THEN** Today shows no meeting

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

### Requirement: Meetings in the terminal
`ot people meetings` SHALL list the timed events of a day, today unless `--on`, that have not ended and have a saved person in them, each person with when the user was in touch, the dates of the next 30 days with gift ideas, what to remember and the open tasks; `--json` SHALL give the events, people and tasks as other commands do.

#### Scenario: Tomorrow
- **WHEN** the user runs `ot people meetings --on tomorrow` and tomorrow has "Lunch with Marta"
- **THEN** it prints the lunch, what to remember about Marta and the tasks open with her

### Requirement: A person at a glance
Under a person's name the page SHALL say how long ago the user was in touch, in the warning colour once the rhythm has passed, how often they want to be, until when they are paused, and a date within 30 days. The rhythm there SHALL be the menu that changes it and pauses or resumes. Where the details are not beside the open tasks and there is neither a day in touch nor a date to say, the first line of what they are about SHALL stand there, and the page SHALL open on the details when no task is open with them. The details SHALL start with what to remember about them, the next meetings and their dates, before how to reach them, circles and ties. Where the page is narrow, as on a phone, the face SHALL stand beside the name without the coloured band; a picture chosen for the top SHALL stay.

#### Scenario: On a phone
- **WHEN** Marta was heard from five weeks ago and has her birthday in nine days
- **THEN** the line under her name says both

#### Scenario: Nothing open
- **WHEN** the user opens the dentist on a phone and no task is open with them
- **THEN** the page shows the details

#### Scenario: No band on a phone
- **WHEN** the user opens Marta, who has no top picture, on a 390 px phone
- **THEN** her face is beside her name at the top of the page, and on a wide screen the band in her colour is above them

### Requirement: Circles in the user's order
The Circles view SHALL list circles in the user's own order. Each circle's menu SHALL offer Move up and Move down (not at the first or last place), each one step of undo history, written as the circle's `position` offline and converging by last-writer-wins. Under each face the person's name and how long it has been SHALL be centred. On a narrow page a circle SHALL show one line of faces with first names, those the user has not been in touch with for longest, and the number of the others, and SHALL open into the rows of the list, which say how long it has been and offer in touch today; it SHALL stay open or closed while the app is open. The People page SHALL open on the view (Everyone, Circles, Orbit or Places) last chosen on that device, with no setting.

#### Scenario: Family first
- **WHEN** the circles read Work, Friends, Family and the user chooses Move up on Family twice
- **THEN** they read Family, Work, Friends on every device of the user, and Undo moves Family back one place

#### Scenario: Back on Circles
- **WHEN** the user chose Circles, closed the app and opens People again on the same device
- **THEN** People shows Circles

#### Scenario: A circle on a phone
- **WHEN** seven people are in Family and the user opens it on a phone
- **THEN** its four faces and "+3" give way to seven rows, each with how long it has been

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

### Requirement: Import from Monica
**Import contacts** SHALL read the JSON export of Monica 4 and of the Monica after it, of at most 250 MB and 5,000 people, on the device, through the same choice as the export of OpenTodo People, recognising which file it is. It SHALL store, for each person chosen: name, nickname, ways, about, notes and gifts given or received as what to remember, gift ideas, birthday, yearly reminders as dates, the city they live in, and as details how you met, gender, food, pets, other accounts and any other field; tags, groups and categories as circles; how often to stay in touch as a rhythm of their own; ties; whether they are a favourite, archived or have died; and as the last day in touch the latest of what Monica recorded, never a day to come. Open tasks, and reminders with another rhythm or a day to come, SHALL become tasks under **To do** with their day and repetition, topics to bring up tasks under **To talk about**, and money that is not settled tasks under **Lent** or **Borrowed**. The contact that is the user SHALL be left out. When the file holds a journal, activities, calls, conversations, life events, photos or documents, the dialog SHALL say that they are not brought, and it SHALL name the people whose texts are longer than fits. Undo, a second import and values that cannot be read SHALL behave as for the export of OpenTodo People.

#### Scenario: Move from Monica
- **WHEN** the user imports an export of Monica 4 in which Marta owes them 20 EUR, is Elio's stepmother and has the tag "Choir"
- **THEN** "20.00 EUR" is under Lent on her page, Elio is her stepchild and she his stepparent, and she is in the circle Choir

#### Scenario: A reminder every two months
- **WHEN** the file holds a reminder "Call her" every two months since November
- **THEN** a task "Call her" repeats every two months, due on its next day from today

#### Scenario: Calls and activities
- **WHEN** the file holds a call on 2 December 2026 and an activity in November
- **THEN** the person was last in touch on 2 December 2026, and the dialog said that calls and activities are not brought

### Requirement: Circles that fill themselves
A circle SHALL hold the people put in it or, when it has conditions, exactly the people who meet all of them: being in a circle whose people were chosen, living in a place (ignoring case, accents and repeated spaces), not having been in touch for a number of days, having something open with them, of any kind or of one, and having a birthday within a number of days. Archived people and people who have died SHALL not be in one. Who is in it SHALL be worked out on the device, offline and with end-to-end encryption too, and follow every change without the circle being touched. The conditions SHALL be content, encrypted as the name is. Such a circle SHALL have no rhythm, and nobody SHALL be put in it or taken out by hand. A condition the client does not know SHALL leave the circle empty.

#### Scenario: It keeps itself
- **WHEN** a circle holds who lives in Berlin and was not in touch for 90 days, and the user marks Lena, who is in it, as in touch today
- **THEN** Lena leaves the circle at once, on every device

#### Scenario: Chosen again
- **WHEN** a circle with Tom in it is made to fill itself and later to be chosen again
- **THEN** Tom is in it

#### Scenario: Without a condition
- **WHEN** the user chooses By conditions and no condition
- **THEN** the circle cannot be saved

### Requirement: Circles that fill themselves outside the app
The API SHALL keep a circle's conditions as `rule`, refusing with 400 `invalid_input` what is neither empty nor a JSON object of at most 2,000 bytes. `ot people circle` SHALL set and take away each condition, and `ot people circles` SHALL list the people who meet them. `list_people` SHALL name such a circle with its conditions as untrusted text and the ids of the people in it an AI app may see, and leave it out when there is none; naming it in `circle_ids` SHALL read as `not_found`.

#### Scenario: In the terminal
- **WHEN** the user runs `ot people circle "In Berlin" --lives-in Berlin` and then `ot people circles`
- **THEN** In Berlin lists everybody who lives in Berlin

#### Scenario: Only a hidden person meets it
- **WHEN** the only person who meets a circle's conditions is hidden from AI apps
- **THEN** no answer names the circle

### Requirement: A new name from the assignee field
While People is on, a name the user adds under a task's Assignee → Not in the app SHALL also be saved as a person with that name, and the task SHALL wait on that person (a `waiting` link), written together in one step of undo history and offline. While People is off, the task SHALL wait on the typed name only, as before.

#### Scenario: Somebody new
- **WHEN** People is on and the user types "Giulia" under Assignee and adds her
- **THEN** Giulia is in People with the task under Waiting on, and one Undo takes both the person and the wait back

#### Scenario: People off
- **WHEN** People is off and the user adds "Giulia" under Assignee
- **THEN** the task waits on "Giulia" and nobody is added to People

### Requirement: History
A person's page SHALL list the days the user was in touch with them, the newest first, each with how it was (in person, a phone call or a message) and one line of up to 280 characters on what about, both optional. The user SHALL be able to add a day up to today from the page's Add, change a line and delete it, each as one step of Undo. The last day in touch SHALL always be the newest one. A last day in touch from an older app, an import or the API SHALL be in the list too, and SHALL stay when a newer day is added here. On an encrypted account how and what about SHALL be encrypted. There SHALL be no photos and no diary pages.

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

### Requirement: A task shows its people
While People is on, a task linked to people SHALL show them: its row SHALL name the first linked person (their face and name, then "+n" for the rest) in its metadata, after the assignee, and the open task SHALL have a **With** line listing each linked person with their face, each opening their page; the line SHALL offer to link someone else and to take a person off, as the menu's Person item does, in one step of Undo. A person who is archived, deleted, has died or whom the device cannot read SHALL not be shown. Links stay personal: members of a shared project SHALL never see them. It SHALL work offline and under end-to-end encryption, since it reads only the device's own data.

#### Scenario: Added from a person's page
- **WHEN** the user adds "Return the drill" with + on Marta's page and opens the Inbox
- **THEN** the row of "Return the drill" shows Marta's face and name, and its With line opens Marta's page

#### Scenario: A shared project
- **WHEN** Ada links a task of a project shared with Ben to Marta
- **THEN** Ada sees Marta on the task, and Ben sees nothing of her

#### Scenario: People off
- **WHEN** the People space is off
- **THEN** no row and no task shows a person

### Requirement: Name someone while adding a task
While People is on, in every quick add that reads tokens (the list's line, a section's add row, the phone's sheet, the command bar's Add mode, each line of a multi-line paste and the native quick add sheets), a `&name` token that names no member of the target project SHALL name one of the user's people: one whose name is not archived, who has not died and whose name the device can read. A person SHALL answer to their whole name without spaces, its first word and their nickname, ignoring case and accents; one exact match SHALL win, else one prefix match. The first token that names a person SHALL be removed from the title and previewed as a dismissible chip "With" and their name, and the new task SHALL be linked to them ("about") in its creating batch, offline included. A token several people answer to SHALL stay in the title with a grey chip that says how many match, naming nobody; one nobody answers to SHALL stay in the title. Typing `&` SHALL list the members first, then the people, narrowed as typed; picking a person SHALL insert a token that names only them. The link SHALL be the user's own, as every link to a person.

#### Scenario: In the Inbox
- **WHEN** the user has Marta Neri in People and enters `Call about the keys &marta` in the Inbox
- **THEN** the task "Call about the keys" lands in the Inbox linked to Marta Neri, its row names her, and the preview showed "With Marta Neri"

#### Scenario: A member comes first
- **WHEN** the shared list "Flat" has the member Marta Rossi, the user has Marta Neri in People and enters `Fix the tap &marta` in "Flat"
- **THEN** the task is assigned to Marta Rossi and linked to nobody

#### Scenario: Two people with one name
- **WHEN** the user has Marco Gialli and Marco Verdi in People and enters `Dinner &marco`
- **THEN** the title is `Dinner &marco`, nobody is linked and a grey chip says 2 people match

#### Scenario: People off
- **WHEN** People is off and the user enters `Call &marta`
- **THEN** the title is `Call &marta` and nothing is linked

### Requirement: The list of people
Each person in the list SHALL show under their name when the user was last in touch with them and one of their circles, the one whose rhythm counts for them or else their first; a person with neither SHALL show the name alone. While they are paused the row SHALL say until when in place of the circle. The time SHALL be marked when the person is due and only then. From nine people on the user SHALL be able to order the list by name, by who has been quiet the longest, or by whose date comes next, and the device SHALL remember it. In the last two orders those without a day in touch or without a date SHALL come last, by name, the pinned SHALL stand in the list, and by next date each row SHALL name that date.

#### Scenario: Over the rhythm
- **WHEN** Marta is in Close friends, every month, and was last in touch six weeks ago
- **THEN** her row says "6 weeks ago · Close friends" with the time marked

#### Scenario: No rhythm
- **WHEN** Tom has no rhythm and was last in touch two years ago
- **THEN** his row says so and nothing is marked

#### Scenario: Longest silence
- **WHEN** the user orders by longest silence and comes back the next day
- **THEN** who was in touch longest ago is first, pinned or not, and those never marked are last

### Requirement: In touch from the list
From a person's row the user SHALL be able to say they were in touch today, yesterday or on another day up to today, and to pause them while they have a rhythm or end the pause, without opening their page. On touch a swipe to the right SHALL say today and a swipe to the left SHALL offer the pause; with a mouse or a keyboard the row SHALL have a control for today. The row's menu SHALL hold all of it. Each SHALL be one step of Undo. A gesture that has nothing to do SHALL not move the row, and nothing SHALL be offered for somebody archived or dead. A person's page SHALL offer yesterday and another day beside today.

#### Scenario: Swiped to the right
- **WHEN** the user swipes Marta's row to the right
- **THEN** she was in touch today, her history has the day, and Undo takes it back

#### Scenario: Yesterday
- **WHEN** the user chooses Yesterday in the menu of Marta's row
- **THEN** her history has yesterday and her row says so

#### Scenario: Nothing to pause
- **WHEN** Tom has no rhythm and the user swipes his row to the left
- **THEN** the row stays where it is and his menu has no Pause

#### Scenario: Without a gesture
- **WHEN** the user reaches a row with the keyboard
- **THEN** its check and its menu are shown and do the same

### Requirement: Actions on a person's page
Under the name a person's page SHALL offer **In touch today**, with yesterday and another day beside it, a call and an email when there is a number and an address, and one **Add**. Once they were in touch today the action SHALL stay in its place, done. Add SHALL offer something to talk about, to wait on, to do, lent or borrowed, and a day in touch; on a phone it SHALL be the round add button. Nothing else on the page SHALL add a task. Somebody archived or dead SHALL not be offered In touch today, and somebody dead no open task.

#### Scenario: From the round button
- **WHEN** the user taps the round button on Marta's page and chooses To talk about
- **THEN** the page shows the open tasks with a line under To talk about, and Enter adds what is typed there

#### Scenario: Said today
- **WHEN** the user chooses In touch today
- **THEN** her history has today, the action is shown as done, and another day can still be added

### Requirement: Correcting a detail in its place
What to remember, dates, gift ideas and what is known about a person SHALL each be changed where they are read: the section becomes a form with Save and Cancel, Escape cancels, and only that section can be edited at a time. Saving SHALL write only what changed, as one step of Undo. At the end of the details the page SHALL offer what is still missing, each opening its section with a new line. Editing the whole person, with their name and pictures, SHALL stay in the page's menu. What the device cannot read SHALL not be offered for change.

#### Scenario: One line to correct
- **WHEN** the user chooses the pencil beside To remember, changes the text and saves
- **THEN** the new text stands in its place and nothing else of the person was written

#### Scenario: A missing birthday
- **WHEN** Tom has no birthday and the user chooses Birthday at the end of his details
- **THEN** the dates open with an empty birthday to fill in

### Requirement: Several people at once
In Everyone the user SHALL be able to select several people, from the page's menu, with `Ctrl`/`⌘` or Shift and a click, or with the keys tasks and notes use, and then put them all in a circle or take them out of one they are all in, make a new circle of them, set how often to hear from them, or archive them. Each action SHALL be one step of Undo and work offline. While people are selected a tap SHALL tick instead of opening, swipes SHALL rest, and nobody SHALL move in the list; the pinned SHALL be tickable where they stand. Somebody archived SHALL not be ticked, and a circle that fills itself SHALL not be offered. The selection SHALL stay on the device and never be synced.

#### Scenario: Three into Family
- **WHEN** the user ticks three people and chooses Family
- **THEN** all three are in Family beside the circles they had, the ticks go, and one Undo takes all three out

#### Scenario: Archived together
- **WHEN** the user ticks two people and chooses Archive
- **THEN** both leave the list with the reminders of their dates, and one Undo brings both back

### Requirement: Circles after an import
After an import that added people without a circle, People SHALL show them one at a time with their name and the circles; choosing a circle SHALL put them in it and show the next. The user SHALL be able to skip somebody, go back, make a new circle, give them a rhythm of their own, and close at any time; what was chosen until then SHALL stay. Going back SHALL show the circles they are in; choosing one again SHALL take them out, and choosing another SHALL replace the one given in this step. It SHALL not be shown when nobody without a circle was added.

#### Scenario: Twenty people
- **WHEN** the user imports 20 people from a file and taps a circle for each
- **THEN** 20 taps later everyone is in a circle and the list is shown

#### Scenario: A second thought
- **WHEN** the user puts Ada in Family, goes back and chooses Work
- **THEN** Ada is in Work and not in Family

#### Scenario: Only updates
- **WHEN** an import changes a number of somebody already here and adds nobody
- **THEN** nothing is asked

### Requirement: People in the phone's tab bar
People SHALL be one of the places the phone's tab bar can hold (`appearance-preferences` "Tab bar places") while the user has People on, and SHALL be current on the list and on every person's page. With People off the bar SHALL show a default place instead and keep the stored choice.

#### Scenario: In the third place
- **WHEN** the user chooses People in the third row of Tab bar
- **THEN** the third tab opens People and is current there

### Requirement: Keys in the list of people
On the views of People that list people as rows, `j` or `↓` and `k` or `↑` SHALL move to the next and the previous person, Enter SHALL open the focused one, and `c` SHALL say the user was in touch with them today. In Everyone `x` or Space SHALL tick the focused person, Shift with an arrow SHALL extend, `Ctrl`/`⌘`+`A` SHALL tick everybody, and with somebody ticked `.` SHALL open the circles, `e` SHALL archive and Escape SHALL end the selection.

#### Scenario: Down to Bea
- **WHEN** nobody is focused and the user presses `j` twice and then `c`
- **THEN** the second person was in touch today

### Requirement: Linking a task that exists to someone
On a person's page, the line that adds a task to a group SHALL also offer, once two letters are typed, up to five open tasks whose title or notes hold every typed word and that are not on the page yet; choosing one SHALL link that task to the person in that group, as the task's own menu does, and create nothing. On an open task, while People is on and nobody is linked to it, **Add** SHALL offer **With**, which opens the With line's people picker.

#### Scenario: Link an existing task from the person's page
- **WHEN** the person opens Add → To do on Marco's page and types "summer" while a task "Book the summer house" is open
- **THEN** the line offers to link it, and choosing it links the task to Marco without adding a task

#### Scenario: With from Add
- **WHEN** a task is linked to nobody and the person chooses Add → With
- **THEN** the people picker opens, and the chosen person shows on the task's With line

### Requirement: A task for a circle
A circle's menu SHALL offer **Task for everyone…** when somebody is in it, asking for a title, a date (today at first, or none) and which of its people, all ticked at first, with the count ticked. **Add** SHALL make, as one step of Undo and offline, one Inbox task with that title and date and under it an undated subtask named after each person ticked, linked to them under **To do**. Nobody archived or who has died SHALL be listed.

#### Scenario: Wishes for the new year
- **WHEN** Friends holds Lena and Tom, and on 1 January the user chooses Task for everyone… in it, types "Happy new year", unticks Tom and adds
- **THEN** the Inbox has "Happy new year" for 1 January with one subtask "Lena", which Lena's page lists under To do, and Tom's page nothing

#### Scenario: Undo
- **WHEN** the user then chooses Undo
- **THEN** the task, its subtasks and their links are gone

#### Scenario: Somebody archived
- **WHEN** Ada is archived and in Friends
- **THEN** the dialog does not list her and no subtask is made for her

### Requirement: In touch after a task done with someone
When the user completes a task linked to exactly one person who is neither archived nor dead and whose history has no day for today, and People is on, the completion's notice SHALL offer **In touch today** beside Undo. Choosing it SHALL add today to their history as one step of Undo; not choosing it SHALL write nothing.

#### Scenario: Wished Lena a happy new year
- **WHEN** the user ticks the subtask "Lena" of "Happy new year" and chooses In touch today
- **THEN** Lena's page says the user was in touch today

#### Scenario: Already in touch
- **WHEN** the user was in touch with Lena earlier today and ticks her subtask
- **THEN** the notice offers only Undo

### Requirement: Reach the person of a task
When an open task is with one person, its With line SHALL end in a button that calls their first phone number and one that writes to their first email address, each only when they have one.

#### Scenario: Call from the subtask
- **WHEN** Lena has a phone number and the user opens her subtask
- **THEN** one tap on the phone button starts a call to her number
