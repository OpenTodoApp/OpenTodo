## MODIFIED Requirements

### Requirement: Markdown markers around the caret
While the editor has focus and the caret (or the start of the selection) is inside text with bold, italic, strikethrough, inline code or a link, the editor SHALL show that span's Markdown markers around it in a muted tone: `**` for bold, `_` for italic, `~~` for strikethrough, `` ` `` for inline code, and `[` before and `](address)` after a link. On a heading line holding the caret, the editor SHALL show its `#` markers in the margin at the line's start. The markers SHALL disappear when the caret leaves the span or the editor loses focus. At the start or end of a span the caret SHALL be inside it when text typed there takes that formatting and outside it otherwise, and the span's marker at the caret SHALL be drawn on the other side of the caret: `**word|**` while typing continues bold, `**word**|` while it is plain. The arrow key towards the end of the line (→, or ← in right-to-left text) at the end of a span that typing would continue SHALL step out of it, so that text typed next does not take that formatting, without moving the caret; where no such span ends at the caret the key SHALL move the caret as usual. They SHALL be drawn only: they SHALL NOT be part of the note's text, its plain-text projection, the clipboard or its sync, and the caret SHALL NOT stop inside them. A read-only note SHALL NOT show them.

#### Scenario: Caret enters bold text
- **WHEN** a note reads "take the **morning ferry**" and the user moves the caret into "morning"
- **THEN** a muted `**` shows before "morning" and after "ferry", and the text is still bold

#### Scenario: Caret leaves
- **WHEN** the caret moves from "morning" to the next word, outside the bold span
- **THEN** the markers are gone and the line reads "take the morning ferry" with "morning ferry" in bold

#### Scenario: Markers are not text
- **WHEN** the caret is inside a bold span and the user copies the paragraph, or another device syncs the note
- **THEN** the copied text and the synced note hold the paragraph as before, with no marker characters added

#### Scenario: Heading level
- **WHEN** the caret is on a level-two heading
- **THEN** `##` shows in the margin at the start of that line, and no other heading shows its markers

#### Scenario: Stepping out at the end of a line
- **WHEN** a note ends with the bold word "vet", the caret is after it showing `**vet|**`, and the user presses →
- **THEN** the caret stays at the end of the line, the markers read `**vet**|`, and the space and words typed next are plain

#### Scenario: Plain at the caret, marker before it
- **WHEN** the caret is at the end of a link, or at the end of bold text after Bold was turned off at the caret
- **THEN** the closing marker is drawn before the caret

## ADDED Requirements

### Requirement: Formatting the last word of a line from the row
When Bold or Italic in the formatting row applies its formatting to a selection that ends at the end of its line, the editor SHALL place the caret at the end of the selection, outside the formatting just applied, so that text typed next is plain. A selection that ends anywhere else SHALL stay selected as before. Only the caret and the formatting of what is typed next change: the note's text, its sync and offline behaviour are unchanged.

#### Scenario: Bold on the last word on a phone
- **WHEN** a task's note reads "call vet", the user double-taps "vet" and taps Bold in the row, then types " now"
- **THEN** the note reads "call **vet** now", with "now" plain

#### Scenario: A word in the middle of a line
- **WHEN** the user selects "vet" in "call vet now" and taps Bold in the row
- **THEN** "vet" is bold and stays selected
