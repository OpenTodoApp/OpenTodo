## ADDED Requirements

### Requirement: Total row under Number columns
In a project's Columns layout on a wide screen, when at least one open task drawn in the list holds a numeric value in a Number field, the table SHALL show a total row below the open rows and before the Completed group: the task column SHALL read "Total", one cell per Number column SHALL show the sum of the values of the open tasks drawn in the list (subtasks included as they are shown), in the user's locale number format with tabular figures and a muted tone, and the cells of other columns SHALL be empty. Completed tasks and their Completed group SHALL be left out. Values that do not match the Number type SHALL be skipped, and the row SHALL be hidden when no open task drawn holds a numeric value in any Number column. The total SHALL be computed on the device from local data: it SHALL write no operation, require no schema change, and work offline and in encrypted accounts. While more than one section of the project holds open rows, each section SHALL end with a Subtotal row, quieter than the Total row, summing its own open rows (its Later included) the same way; a section whose rows hold no value SHALL show none, and with only one such section no Subtotal SHALL be shown, since it would repeat the Total (GitHub issue #3498).

#### Scenario: Sum open tasks
- **WHEN** "Bills" has the Number field "Minimum payment" and its Columns layout shows open tasks with 1200 and 35.5
- **THEN** the total row reads "Total" and shows "1,235.5" under "Minimum payment", with the other columns' cells empty

#### Scenario: Completed tasks are left out
- **WHEN** an open task holds 120 and a completed task holds 50 in the same Number field
- **THEN** the total row shows 120, and opening the Completed group does not change it

#### Scenario: Subtasks as shown
- **WHEN** a task holds 100 and its visible subtask holds 40
- **THEN** the total row shows 140; folding the parent hides the subtask from the list and the total shows 100

#### Scenario: Non-numeric values and no values
- **WHEN** a task holds a stored value that does not match the Number type and another holds 40, or no open task holds a Number value
- **THEN** the non-numeric value is skipped and the total shows 40, or the total row is not shown

#### Scenario: A subtotal per section
- **WHEN** a project's Amount column holds 120 and 30 under Client A and 25 under Client B
- **THEN** a Subtotal row reads 150 at the end of Client A and 25 at the end of Client B, and the Total row still reads 175

#### Scenario: Offline and encrypted
- **WHEN** the device is offline, or the account is end-to-end encrypted, and the user opens the project in the Columns layout
- **THEN** the total row shows the same sum from the local tasks and writes no operation
