## ADDED Requirements

### Requirement: Island header

From 768 px the page's own header row of a level-one sticky header SHALL be drawn in a floating capsule (rounded, translucent pop surface, a 1 px border and a soft shadow) on the page's band, with no rule under it, unless the page shows its title itself. Once the page's content has scrolled more than 12 px the capsule SHALL draw in towards the middle and a day page's briefing line SHALL fold away; back at the top both SHALL return, and a header narrower than its row's room SHALL keep its full width. Where the device has a fine pointer that can hover, the page's actions other than its menus SHALL show only while the header is pointed at, holds the focus or has one of its menus open, and SHALL stay reachable with the keyboard; on a touch device every action SHALL stay visible. With reduced motion the changes SHALL happen without animation. Below 768 px the header SHALL be unchanged.

#### Scenario: The header at rest

- **WHEN** a person opens Today on a computer
- **THEN** the title, the lead line and the menu sit in a rounded capsule at the top of the page, with the briefing line under the row

#### Scenario: The list scrolls under it

- **WHEN** the person scrolls the list down
- **THEN** the capsule draws in towards the middle and the briefing line folds away, and both come back at the top

#### Scenario: Actions on demand with a mouse

- **WHEN** the pointer is away from the header on a computer
- **THEN** only the page's menu shows, and Filter, Display and the other actions show as soon as the header is pointed at or tabbed into

#### Scenario: A touch tablet

- **WHEN** a page is open on a touch tablet
- **THEN** every action of the header shows

#### Scenario: The phone is unchanged

- **WHEN** a page is open below 768 px
- **THEN** the shell's bar and the day head look and behave as before
