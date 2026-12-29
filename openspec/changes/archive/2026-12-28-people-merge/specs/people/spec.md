# people Specification (delta)

## ADDED Requirements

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
Merging SHALL keep the person the user chose with their name and id, and give them everything kept about the other, their tasks by group and their ties, losing nothing of either; it SHALL be one step of undo history. Links to the other in notes SHALL lead to the person kept, whose page SHALL list those notes. When the two together pass a person's limits, nothing SHALL be merged and the user SHALL be told.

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
