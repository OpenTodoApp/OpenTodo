## ADDED Requirements

### Requirement: Out of a heading without a keyboard
Heading 1, 2 or 3 chosen from the editor's menus on a heading of that level SHALL make the line normal text, and on any other line a heading of that level. The menus SHALL offer **Normal text**, as `Ctrl+Alt+0` does, only while the caret's line is a heading or a code block. It is an ordinary note edit: applied offline at once, converging like any block change.

#### Scenario: A second tap takes the heading off
- **WHEN** the caret is in the line "Groceries", and the user chooses Heading 1 twice
- **THEN** the note reads `# Groceries` after the first and `Groceries` after the second

#### Scenario: Normal text
- **WHEN** the caret is in the heading "Groceries" and the user opens More in the formatting row
- **THEN** Normal text is offered, and choosing it leaves the line `Groceries`

#### Scenario: Not offered on normal text
- **WHEN** the caret is in a paragraph
- **THEN** Normal text is not offered
