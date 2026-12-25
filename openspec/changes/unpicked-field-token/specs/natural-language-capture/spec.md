## ADDED Requirements

### Requirement: A started token nothing is picked for
When a field control of quick add (a field button beside a list's field, a row of the command bar's Add mode, a tool or placeholder chip of the phone's sheet) has started a token at the end of the line, and the line still ends with exactly that bare token, the token SHALL be removed again, leaving the line as it was before the control was used, when the user presses Escape, the field loses focus, another field control is used, or the task is added; the added task SHALL NOT carry the bare token in its title. Escape that removes the token SHALL keep the field focused and the surface around it open. Once anything is typed or picked after the token, or when the user typed the bare token themselves, it SHALL stay. Only the line changes, so the requirement has no offline or convergence behaviour of its own.

#### Scenario: Escape after Project
- **WHEN** the user types `Buy primer` in a list's quick add, clicks Project and presses Escape
- **THEN** the line reads `Buy primer`, the project suggestions are closed and the field keeps focus

#### Scenario: Another field
- **WHEN** the user types `Buy primer`, clicks Project and then Priority
- **THEN** the line reads `Buy primer p` and the priority levels are listed

#### Scenario: Leaving the field
- **WHEN** the user types `Buy primer`, clicks Priority and then clicks elsewhere on the page
- **THEN** the line reads `Buy primer`

#### Scenario: Adding without a pick
- **WHEN** the user types `Buy primer`, clicks Label and presses the add button without picking a label
- **THEN** the task "Buy primer" is added with no label

#### Scenario: A token typed by hand
- **WHEN** the user types `Buy primer #` and presses Escape
- **THEN** the line still reads `Buy primer #`
