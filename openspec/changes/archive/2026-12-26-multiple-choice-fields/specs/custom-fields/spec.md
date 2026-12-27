## ADDED Requirements

### Requirement: Multiple choice fields
A field definition MAY have the type `choices` besides the types listed in "Field definition entity". It SHALL have options like a choice field, with the same limits, editor and rename behaviour. Its value SHALL be a string of one or more of its options, one per line, each at most once, written in the options' order; an empty selection SHALL clear the value (null). Clients, the REST API and assistant tools SHALL refuse a line that is not an option, a repeated line or an empty value, with the same error as a choice outside its options. The server's shape check SHALL stay the one of every value (a string), so the value and its definition may arrive in any order. Values SHALL be written offline as one `fields.<id>` operation and SHALL converge by last-writer-wins on the whole value.

The task panel SHALL edit the value with a picker that toggles options and stays open, reachable with Enter or Alt+Down; rows, cards, columns and the assistant SHALL show the options joined by commas. Renaming an option SHALL rewrite it inside every value holding it, as ordinary operations, in the same scopes as a choice field's rename. A default value MAY hold several options; a default with a line no longer among the options SHALL be no default. A filter term `name = value` SHALL match a task whose value holds that option, ignoring case. A desk's form that targets the field SHALL offer its options and set the one the visitor picks. A client that does not know the type SHALL show the value read-only as text.

#### Scenario: Two people in one field
- **WHEN** the user adds the field "For" of type multiple choice with options "Anna", "Luca" and "Sara", and picks Luca then Anna on a task while offline
- **THEN** the task holds "Anna" and "Luca", its row shows "For Anna, Luca", and the value reaches the other devices after the network returns

#### Scenario: Filter by one option
- **WHEN** tasks hold "Anna", "Anna, Luca" and "Luca" and the user filters `for = anna`
- **THEN** the first two tasks match

#### Scenario: Rename an option held with others
- **WHEN** the option "Luca" is renamed "Luca B." and a task holds "Anna" and "Luca"
- **THEN** the task holds "Anna" and "Luca B."

#### Scenario: Value outside the options
- **WHEN** an API client patches the field with "Anna\nMarco" and "Marco" is not an option
- **THEN** the response is 400 `invalid_input` naming the field and nothing changes

#### Scenario: Older client
- **WHEN** a client that does not know `choices` shows a task holding "Anna" and "Luca"
- **THEN** it shows the value as text and does not change it
