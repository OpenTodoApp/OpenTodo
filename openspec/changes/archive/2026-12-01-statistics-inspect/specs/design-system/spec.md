## MODIFIED Requirements

### Requirement: Three surfaces
Screens SHALL use five surface styles only: row (row radius, no shadow, the hover token as its hover tint), card (card radius, no shadow, a border), overlay (popover radius, the popover surface, the strong edge, the third elevation), column (card radius, sunken fill, no shadow, no border in light, border in dark; for a board column, the Statistics dashboard and any other container of cards), and flat section (no fill, no radius, no shadow, separated from its neighbours by vertical space and one hairline; for the secondary sections of a settings page). Lists and cards SHALL be flat: only overlays carry a shadow. Each style SHALL be one component class in the stylesheet. Raw radius and shadow utilities SHALL not appear in screens; the token lint SHALL fail on them.

#### Scenario: Raw shadow in a screen
- **WHEN** a change uses a raw shadow utility in a screen
- **THEN** the token lint fails naming the file and line

#### Scenario: Column surface by its class
- **WHEN** a screen draws a container of cards with the column class
- **THEN** it has the sunken fill, the card radius and no shadow in light, a border in dark, and the token lint passes

#### Scenario: Hand-made flat section
- **WHEN** a screen separates two sections with a raw border utility instead of the flat section class
- **THEN** the token lint fails naming the file and line

#### Scenario: Overlay on the popover surface
- **WHEN** a menu, popover, tooltip or sheet opens over a list in dark mode
- **THEN** it is drawn on the popover surface with the strong edge and a shadow, while the cards and rows under it have no shadow
