## MODIFIED Requirements

### Requirement: The add bar at the bottom

From 768 px, on a page that lists tasks and offers quick add, the quick add SHALL be a bar floating at the bottom of the list's column, centred, at most 44 rem wide, in sight while the list scrolls, on a surface of its own with a soft fade of the page behind it, which takes the colour of the project the line names (its edge, a faint wash and the focus edge) unless that colour reads as grey or high contrast is on, and the list SHALL end with room enough that its last row can scroll above the bar. The bar SHALL keep everything quick add does today: parsing, chips, dictation, paste to tasks, its draft and its shortcuts (`q` focuses it). In the bar the chips the line understood SHALL show inside the bar, on a row over the field, and the bar SHALL NOT repeat the title as a line of its own, since the field shows it. While tasks are selected, the selection bar SHALL take the bar's place. Toasts SHALL show above the bar, never over it. Below 768 px the add sheet of the phone SHALL be unchanged. The bar is device interface state: it writes no op and behaves the same offline.

#### Scenario: Adding at the end of a long list

- **WHEN** a person scrolls Today on a computer to its last row
- **THEN** the bar stays at the bottom of the column and the last row ends above it

#### Scenario: Selecting tasks

- **WHEN** the person selects two tasks
- **THEN** the selection bar shows where the add bar was, and the add bar comes back when the selection ends

#### Scenario: The phone is unchanged

- **WHEN** the same page is open below 768 px
- **THEN** the add sheet behaves as before

#### Scenario: The bar takes the project's colour

- **WHEN** a person types a line that names a project with a green colour in the add bar
- **THEN** the bar's edge and wash turn green while the chip is there, and turn back when it goes; a grey project leaves the bar as it was

#### Scenario: The chips over the field

- **WHEN** a person types "Call the plumber tomorrow 15:00 #Work" in the bar
- **THEN** the date and project chips show inside the bar over the field, and no line repeats "Call the plumber"
