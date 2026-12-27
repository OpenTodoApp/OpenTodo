## ADDED Requirements

### Requirement: Callouts

A quote whose first line starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` (any letter case) SHALL be drawn as a callout of that kind, with the kind's icon and name and the marker hidden, wherever notes Markdown is rendered. The stored text SHALL stay the Markdown as written.

#### Scenario: A warning in a note
- **WHEN** a note contains `> [!WARNING]` followed by `> The fitters come on Tuesday.`
- **THEN** the note shows a Warning callout with that sentence, and the API returns the same two lines

#### Scenario: An ordinary quote
- **WHEN** a quote does not start with a marker
- **THEN** it is drawn as a quote

### Requirement: Callouts while writing

In the editor a quote that starts with a marker SHALL be drawn as a callout while the user writes, the marker shown as the kind's name except while the caret is inside it. The slash menu SHALL offer **Callout**, **Tip** and **Warning**, each turning the current line into a callout of that kind.

#### Scenario: Slash command
- **WHEN** the user picks Tip from the slash menu on the line `Measure twice`
- **THEN** the line becomes a Tip callout and the note saves `> [!TIP]` and `> Measure twice` on two lines
