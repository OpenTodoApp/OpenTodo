# Spec Delta

## ADDED Requirements

### Requirement: Markdown markers around the caret
While the editor has focus and the caret (or the start of the selection) is inside text with bold, italic, strikethrough, inline code or a link, the editor SHALL show that span's Markdown markers around it in a muted tone: `**` for bold, `_` for italic, `~~` for strikethrough, `` ` `` for inline code, and `[` before and `](address)` after a link. On a heading line holding the caret, the editor SHALL show its `#` markers in the margin at the line's start. The markers SHALL disappear when the caret leaves the span or the editor loses focus. They SHALL be drawn only: they SHALL NOT be part of the note's text, its plain-text projection, the clipboard or its sync, and the caret SHALL NOT stop inside them. A read-only note SHALL NOT show them.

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

### Requirement: Backspace undoes an input rule
Right after an input rule changed the text (a Markdown shortcut such as `- `, `## ` or `**bold**`, or a smart typography replacement), pressing Backspace SHALL undo that rule and leave the characters exactly as they were typed, with the caret after them. Any other key, or moving the caret, SHALL end this, and Backspace SHALL then delete as usual.

#### Scenario: A dash that was not a list
- **WHEN** the user types `- ` at the start of a line, the line becomes a bullet item, and the user presses Backspace
- **THEN** the line is a paragraph again holding `- ` with the caret after the space

#### Scenario: Bold that was meant as stars
- **WHEN** the user types `**note**`, it becomes bold "note", and the user presses Backspace
- **THEN** the line holds `**note**` as typed, without bold

### Requirement: Smart typography while typing
While typing outside code, the editor SHALL replace a straight double or single quote with the opening or closing curly quote of the app's language, an apostrophe inside a word with a typographic apostrophe, three dots with an ellipsis, and two hyphens between spaces with an em dash between spaces. No replacement SHALL happen inside a code block or inline code, in pasted text, or in text written by another device. Each replacement is an ordinary edit of the note: it is saved offline at once and converges like any other edit.

#### Scenario: Quotes in English
- **WHEN** the app's language is English and the user types `"Hello," she said`
- **THEN** the text reads “Hello,” she said

#### Scenario: Quotes in German
- **WHEN** the app's language is German and the user types `"Hallo"`
- **THEN** the text reads „Hallo“

#### Scenario: Not in code
- **WHEN** the user types `"x" -- ...` inside inline code or a code block
- **THEN** the characters stay exactly as typed

#### Scenario: Flags stay flags
- **WHEN** the user types `run --force` in a paragraph
- **THEN** the text keeps both hyphens, because they are not between spaces

### Requirement: Plain paste
Pressing Cmd+Shift+V (Ctrl+Shift+V on other systems) in the editor SHALL paste the clipboard's plain text without reading it as Markdown or keeping its formatting: each line of the text becomes a line of the note, and Markdown characters stay as characters. An ordinary paste SHALL keep reading plain text as Markdown as it does today.

#### Scenario: Paste Markdown as text
- **WHEN** the clipboard holds `# Title` and `- item` on two lines and the user presses Cmd/Ctrl+Shift+V in a paragraph
- **THEN** the note holds the two lines as typed, `# Title` and `- item`, with no heading and no list

### Requirement: Highlighted code blocks
A code block whose language is one the app knows SHALL colour its text by kind (keywords, strings, comments, and numbers, names and types) from four theme tokens that hold their contrast in light, dark and high-contrast themes. A block with no language or an unknown one SHALL stay one colour. The grammar for a language SHALL load from the app's own server only when a note shows a block in that language, and typing in a block SHALL never wait for it. The colours SHALL be drawn only: the block's text, its copy and its sync are unchanged.

#### Scenario: A shell command
- **WHEN** a note holds a code block with the language `bash` containing `echo "hi" # greet`
- **THEN** `echo`, the string and the comment show in three different token colours

#### Scenario: Unknown language
- **WHEN** a code block has the language `klingon`
- **THEN** its text shows in one colour and can be edited and copied as usual

### Requirement: Dropping and placing the caret between blocks
While an image, a block or text is dragged over the editor, a line in the accent colour SHALL show where it will be dropped. With the keyboard or a click, the caret SHALL be able to rest before or after a table, an image or a code block where there is no text line, shown as a short horizontal caret, and typing there SHALL start a new paragraph in that place.

#### Scenario: Caret above a table
- **WHEN** a note starts with a table and the user presses the up arrow from its first cell
- **THEN** a horizontal caret shows above the table, and typing a letter starts a paragraph above it

### Requirement: Readable note typography
Text in the editor SHALL follow one set of typographic rules wherever the editor appears: headings with more space above than below and balanced line breaks, list bullets and numbers in the muted tone, quotes with a rule at the start edge in the default text tone, inline code on the sunken fill at a smaller size, links in the accent colour with an underline set below the letters, an accent caret and selections on the accent's soft fill. On a note's own page the body SHALL be larger than in the task panel, with lines kept to a reading width of about 70 characters, and long words SHALL break with hyphens in the app's language. The rules SHALL hold in light, dark and high-contrast themes and in right-to-left languages.

#### Scenario: A long note on its page
- **WHEN** the user opens a standalone note on its own page on a computer
- **THEN** its body text is larger than the same note's text in the task panel, and no line is wider than the reading width

#### Scenario: Right to left
- **WHEN** the app's language is Arabic and a note holds a quote
- **THEN** the quote's rule is on the right, the start edge of the line
