## ADDED Requirements

### Requirement: Short link on a sent line
In reading view and Live Preview the plugin SHALL show each `[opentodo:: <http or https address>]` field as a link with the text "OpenTodo" that opens the address, with the address as its tooltip. In Live Preview the full field SHALL show on every line the cursor or a selection touches. Source mode, fields inside code and the text in the file SHALL be left unchanged.

#### Scenario: Reading a note with sent lines
- **WHEN** a note has the line `- [ ] Call the plumber [opentodo:: https://todo.example.com/?task=8c2a]` and the user opens it in reading view
- **THEN** the line reads "Call the plumber OpenTodo", and "OpenTodo" opens `https://todo.example.com/?task=8c2a`

#### Scenario: Editing the line
- **WHEN** the user moves the cursor onto that line in Live Preview
- **THEN** the line shows `[opentodo:: https://todo.example.com/?task=8c2a]` in full, and the short link comes back when the cursor leaves the line
