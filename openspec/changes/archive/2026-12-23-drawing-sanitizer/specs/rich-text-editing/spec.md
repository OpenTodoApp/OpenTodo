## ADDED Requirements

### Requirement: Drawn markup holds nothing active

The markup of a drawn formula or diagram SHALL pass through a sanitizer independent of the drawing library before it is shown, and SHALL keep no script, event handler, link, frame, form, embedded HTML or external image.

#### Scenario: A diagram library lets something through
- **WHEN** the diagram library returns markup with a `foreignObject`, a `javascript:` link, an event handler or an external image
- **THEN** the drawing is shown without them

#### Scenario: A formula keeps its MathML
- **WHEN** a formula is drawn
- **THEN** its MathML for screen readers is kept
