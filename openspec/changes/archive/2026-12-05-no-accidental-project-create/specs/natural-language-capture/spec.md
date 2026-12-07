# Spec Delta

## MODIFIED Requirements

### Requirement: Token suggestions
In every field that parses (quick add, the task panel's title, the inline title editor), typing `#` at the start of a word SHALL open a list of projects, and typing `@` at the start of a word SHALL open a list of labels, under the field, filtered by the text typed after the symbol and matching any word of the name regardless of case, accents and spaces. Nested projects SHALL show their path. Arrow keys SHALL move through the list, Enter or Tab SHALL pick the highlighted entry, Esc SHALL close the list and keep the text, and a pointer SHALL be able to pick. Picking SHALL replace the typed token with one that resolves to exactly that item and SHALL show its chip at once. When no item has exactly the typed name, the list SHALL end with an entry to create a project or a label with that name. The create entry SHALL be highlighted only when the user moves to it, with ↓ from the entry before it or with a pointer: ↑ from the first entry SHALL wrap to the last project or label, typing that changes the list SHALL highlight its first entry again, and a list that holds only the create entry SHALL have nothing highlighted, so that Enter adds the task with the token left in the title and Tab leaves the list to the field. A project created this way SHALL be a top-level personal project created through the op log, available offline and converging like any project creation. Inside double quotes no list SHALL open.

#### Scenario: Pick a project with spaces
- **WHEN** a project "Home renovation" exists and the user types `Paint the hall #ren` in quick add and presses Enter on the highlighted "Home renovation"
- **THEN** the line reads `Paint the hall #HomeRenovation `, a project chip reads "Home renovation", and adding the task puts it in that project

#### Scenario: Labels list
- **WHEN** labels "errand" and "deep-work" exist and the user types `@d`
- **THEN** a list shows "deep-work" highlighted and "Create label “d”" last

#### Scenario: Create a project offline
- **WHEN** the device is offline, no project "Garden" exists, and the user types `#Garden` and picks "Create project “Garden”"
- **THEN** a top-level project "Garden" exists at once, the chip reads "Garden", and both the project and the task sync when the device is back online

#### Scenario: Same names under different parents
- **WHEN** projects "Work › Docs" and "Home › Docs" exist and the user picks "Home › Docs"
- **THEN** the token inserted resolves to "Home › Docs" and the chip reads "Home › Docs"

#### Scenario: Esc keeps the text
- **WHEN** the project list is open after `#ho` and the user presses Esc
- **THEN** the list closes, `#ho` stays in the line, and quick add is not closed

#### Scenario: Up from the first entry does not reach Create
- **WHEN** a project "ToDo" exists and the user types `Plan week #to` in quick add, presses ↑ and then Enter
- **THEN** "ToDo" stays highlighted, the line reads `Plan week #ToDo `, and no project is created

#### Scenario: Narrowing the list
- **WHEN** projects "Tax", "Tea" and "Tennis" exist, the user types `#t`, presses ↓ twice to "Tennis" and then types `e`
- **THEN** the list shows "Tea", "Tennis" and "Create project “te”", and "Tea" is highlighted

#### Scenario: Only Create on offer
- **WHEN** no project matches "gardn" and the user types `Rake leaves #gardn` in quick add and presses Enter
- **THEN** nothing in the list is highlighted, the task is added with the title `Rake leaves #gardn`, and no project is created

#### Scenario: Create chosen deliberately
- **WHEN** the list shows "ToDo" and "Create project “to”" and the user presses ↓ and then Enter
- **THEN** a top-level project "to" is created as in "Create a project offline"
