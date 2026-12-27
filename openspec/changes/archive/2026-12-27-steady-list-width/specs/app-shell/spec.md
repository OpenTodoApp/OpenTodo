## MODIFIED Requirements

### Requirement: A list keeps to a column on a very wide surface
A list page that shows rows SHALL keep its content to a 64 rem column, aligned to the surface's left edge, while its surface is at least 115 rem wide; below that it SHALL span the surface as before. The surface's width SHALL NOT depend on how many rows the list holds: the scrollbar's room SHALL be kept whether the list scrolls or not. A board, a timeline and the Columns layout SHALL keep the whole surface.

#### Scenario: Ultrawide screen
- **WHEN** the user opens Today on a 2560 px wide window
- **THEN** the header and rows keep to a 64 rem column from the left edge and the space on the right is empty

#### Scenario: Laptop
- **WHEN** the user opens Today on a 1280 px wide window
- **THEN** the page spans the surface as before

#### Scenario: A maximised 1080p window
- **WHEN** the user opens Today, which scrolls, and then Upcoming, which does not, on a 1920 px wide window with classic scrollbars
- **THEN** both span the surface at the same width
