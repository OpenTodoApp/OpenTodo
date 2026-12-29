## ADDED Requirements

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
