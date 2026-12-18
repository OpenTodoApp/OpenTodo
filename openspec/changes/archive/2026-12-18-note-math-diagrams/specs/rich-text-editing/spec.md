## ADDED Requirements

### Requirement: Formulas and diagrams are drawn

A fenced code block whose language is `math`, `latex` or `tex` SHALL be drawn as a display formula, and one whose language is `mermaid` SHALL be drawn as a diagram, wherever notes Markdown is rendered (a note, a task's notes, a comment, a public note page). There the drawing SHALL replace the source, and the block's Copy control SHALL copy the source.

#### Scenario: A formula in a note
- **WHEN** a note contains a fenced block with language `math` and the text `a^2 + b^2 = c^2`
- **THEN** the note shows the formula drawn, and Copy on the block copies `a^2 + b^2 = c^2`

#### Scenario: A diagram on a public note page
- **WHEN** a published note contains a `mermaid` block `flowchart LR; Measure --> Fit`
- **THEN** the page shows two boxes joined by an arrow

### Requirement: Formulas and diagrams while writing

In the editor the source of a formula or diagram block SHALL stay editable and the drawing SHALL be shown under it, redrawn after typing pauses. The slash menu SHALL offer **Formula** and **Diagram**, each inserting such a block with a short example.

#### Scenario: A diagram while writing
- **WHEN** the user types a `mermaid` block `flowchart LR; Measure --> Order --> Fit` in the editor and pauses
- **THEN** a diagram with three boxes joined by arrows shows under the source, and the source can still be edited

#### Scenario: Slash command
- **WHEN** the user picks Diagram from the slash menu
- **THEN** a `mermaid` block with a short example is inserted and its diagram is drawn

### Requirement: A formula or diagram that cannot be drawn

A source that cannot be drawn SHALL show one line saying the formula or diagram could not be drawn, with the source visible.

#### Scenario: Broken formula
- **WHEN** a `math` block holds `\frac{1}{`
- **THEN** the block shows "Could not draw this formula" and its source

### Requirement: Drawing stays on the device

The stored text SHALL be the fenced block as written, so sync, offline editing, convergence, exports and other Markdown readers are unchanged. Drawing SHALL happen on the device, SHALL make no network request, and its code SHALL load only when a block needs it.

#### Scenario: Offline
- **WHEN** the device is offline and the drawing code is in the app's cache
- **THEN** formulas and diagrams draw as they do online, and edits to their source sync later like any note text

#### Scenario: First load
- **WHEN** the app starts on a screen with no formula or diagram
- **THEN** neither drawing library is loaded
