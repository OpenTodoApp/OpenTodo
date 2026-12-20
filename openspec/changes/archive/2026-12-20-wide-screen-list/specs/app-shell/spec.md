## ADDED Requirements

### Requirement: A list keeps to a column on a very wide surface
A list page that shows rows SHALL keep its content to a 64 rem column, aligned to the surface's left edge, while its surface is at least 100 rem wide; below that it SHALL span the surface as before. A board, a timeline and the Columns layout SHALL keep the whole surface.

#### Scenario: Ultrawide screen
- **WHEN** the user opens Today on a 2560 px wide window
- **THEN** the header and rows keep to a 64 rem column from the left edge and the space on the right is empty

#### Scenario: Laptop
- **WHEN** the user opens Today on a 1280 px wide window
- **THEN** the page spans the surface as before
