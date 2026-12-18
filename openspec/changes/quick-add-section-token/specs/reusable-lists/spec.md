# Spec Delta

## MODIFIED Requirements

### Requirement: Adding an existing item reopens it
In a reusable list, adding a task from quick add whose title normalizes equal to that of a live top-level task of the project SHALL NOT create a task. Normalization SHALL ignore case, accents, surrounding white space, repeated white space and one trailing full stop, and SHALL be identical in the web client and the server, pinned by shared test vectors. A completed match SHALL be reopened in place, keeping its notes and labels, with the add's parsed tokens applied to it; a typed section token SHALL move it into that section. An open match SHALL be left unchanged and scrolled into view. A toast SHALL say which happened and offer Add anyway, which creates the task as an ordinary add. Matching SHALL run on the device's local data, so it works offline. Undo SHALL restore the previous completion.

#### Scenario: Milk comes back
- **WHEN** "Milk" is ticked off in the Dairy section of a reusable list and the user adds "milk " from quick add
- **THEN** the ticked Milk is reopened in Dairy, no new task exists, and the toast reads "Milk is back on the list"

#### Scenario: Already on the list
- **WHEN** "Bread" is open and the user adds "Bread"
- **THEN** nothing is written, the Bread row flashes once, and the toast reads "Bread is already on the list"

#### Scenario: Add anyway
- **WHEN** the user chooses Add anyway on that toast
- **THEN** a second, new Bread task is created as an ordinary add

#### Scenario: Accents and case
- **WHEN** "Café" is ticked off and the user adds "CAFE"
- **THEN** Café is reopened

#### Scenario: Subtasks never match
- **WHEN** the project has a subtask "Milk" under "Breakfast" and the user adds "Milk"
- **THEN** a new top-level task is created

#### Scenario: Same vectors on both sides
- **WHEN** the shared normalization vectors are evaluated by the web client and by the server
- **THEN** both produce the same normalized title and the same chosen match for every vector

#### Scenario: A typed section moves the reopened item
- **WHEN** "Milk" is ticked off in the Dairy section and the user adds "milk /Pantry" from the list's quick add
- **THEN** the ticked Milk is reopened in Pantry, no new task exists, and the toast reads "Milk is back on the list"

### Requirement: Aisle sections
While a reusable list has "Sort into aisles" on, the user SHALL be offered to add the nine standard aisle sections (produce, bakery, dairy and eggs, meat and fish, frozen, pantry, drinks, household, personal care), named in the app's language and each carrying its fixed aisle key. A new item added from quick add without a section token SHALL be placed in the first live section of the project whose aisle key matches a word or a sequence of up to four words of its title (the longest wins) in the bundled vocabulary of the app's language, falling back to English. Without a matching section or word it SHALL go where quick add places it today. A reopened item SHALL NOT be moved by the aisle match; a typed section token moves it as "Adding an existing item reopens it" says. The vocabulary SHALL be bundled and evaluated on the device, with no network request.

#### Scenario: Yoghurt to Dairy
- **WHEN** a reusable list with aisle sections and an app in English receives the new item "Greek yoghurt"
- **THEN** the item is created in the section keyed `dairy`, even if it was renamed "Fridge"

#### Scenario: Other language, same list
- **WHEN** a member using the app in Italian adds "latte" to the same list
- **THEN** the item lands in the section keyed `dairy`, whatever its name

#### Scenario: Learned placement
- **WHEN** the user moves "Oat drink" from Drinks to Dairy, ticks it off and later adds "Oat drink" again
- **THEN** it is reopened in Dairy

#### Scenario: Unknown word
- **WHEN** the user adds "Birthday candles" and no vocabulary entry matches
- **THEN** the item is created in the current section or in "No section"
