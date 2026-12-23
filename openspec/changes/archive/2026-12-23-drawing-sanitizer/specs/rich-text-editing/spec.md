## ADDED Requirements

### Requirement: Drawn markup holds nothing active

The markup of a drawn formula or diagram SHALL pass through a sanitizer independent of the drawing library before it is shown, and SHALL keep no script, event handler, link, frame, form or outside resource. A diagram's own settings line SHALL NOT change its styles, theme or label markup.

#### Scenario: A diagram library lets something through
- **WHEN** the diagram library returns markup with a `javascript:` link, an event handler, an image or a script
- **THEN** the drawing is shown without them

#### Scenario: A diagram sets its own CSS
- **WHEN** a `mermaid` block starts with an `%%{init}%%` line that sets `themeCSS` or turns on HTML labels
- **THEN** the diagram is drawn with the app's own styles and plain labels

#### Scenario: A diagram style points outside
- **WHEN** a `mermaid` block styles a shape with `url(/somewhere)`
- **THEN** the drawing loads nothing, and references inside the drawing such as arrowheads stay

#### Scenario: A formula keeps its MathML
- **WHEN** a formula is drawn
- **THEN** its MathML for screen readers is kept
