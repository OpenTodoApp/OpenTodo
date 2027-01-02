## ADDED Requirements

### Requirement: Number totals on a phone
Where the Columns layout is not offered because the screen is narrow, a project's list with at least one Number field SHALL end with a line that names each Number field with a value and its sum, by the rules of the Total row (open tasks shown, subtasks included, completed ones left out, formatted as the cells), and hidden when no task has a value; while two or more sections hold open tasks, each section SHALL end with the same line for its own tasks, named Subtotal.

#### Scenario: Card payments on a phone
- **WHEN** a project with a Number field "Amount" holds Hotel 120 and Taxi 30 in Client A and Lunch 25 in Client B, and is open at 390 px
- **THEN** Client A ends with "Subtotal · Amount 150", Client B with "Subtotal · Amount 25", and the list with "Total · Amount 175"
