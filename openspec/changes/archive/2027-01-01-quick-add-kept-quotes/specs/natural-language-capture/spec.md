## MODIFIED Requirements

### Requirement: Dismiss and escape parsed tokens
The user SHALL be able to reject an interpretation: activating a chip's dismiss control, or pressing Backspace when the caret is at the end of the line and the last chip is highlighted, SHALL keep that text literally in the title and SHALL suppress re-parsing of that span until the span's text changes. While the caret directly follows an attribute token (`#project`, `@label`, `p1`–`p4`, `+duration`, `spent/estimate`, `~energy`) or a link (`https://…`) with no whitespace after it, the token is being typed: Backspace SHALL delete a character and SHALL neither highlight nor dismiss its chip. Text inside double quotes SHALL never be parsed. The quotes SHALL be removed from the saved title when they keep something from being read, and SHALL stay in it as ordinary characters when the words inside would not be read as anything (#4069).

#### Scenario: Dismiss a false positive
- **WHEN** the user types `Review "may" report`, or types `Review may report` and dismisses the due chip for May
- **THEN** the title is `Review may report` and the task has no due date

#### Scenario: Dismissal survives further typing
- **WHEN** the user dismissed the due chip for `may` and keeps typing `... with Ana`
- **THEN** no due chip reappears for `may`

#### Scenario: Keyboard dismissal
- **WHEN** the caret is at the end of the line, after a phrase or a space, and the user presses Backspace twice
- **THEN** the first press highlights the last chip and the second press dismisses it, leaving the text unchanged

#### Scenario: Backspace while typing a token
- **WHEN** a label "errand" exists, the user types `Buy milk @err` with the caret at the end and presses Backspace
- **THEN** the line reads `Buy milk @er` and no chip is highlighted; the same holds after `#Home`, `+30m`, `p1` and `Read https://example.com/pa`

#### Scenario: A finished token is dismissed as before
- **WHEN** the user types `Buy milk @errand ` (with the space) and presses Backspace twice
- **THEN** the first press highlights the label chip and the second dismisses it, leaving the text unchanged

#### Scenario: Quotes that protect nothing stay in the title
- **WHEN** the user types `Fix the "Save" button`
- **THEN** the title is `Fix the "Save" button`, quotes included

#### Scenario: Only the protecting quotes are removed
- **WHEN** the user types `Watch "Next Friday" and "Dune" tomorrow`
- **THEN** the due date is tomorrow and the title is `Watch Next Friday and "Dune"`
