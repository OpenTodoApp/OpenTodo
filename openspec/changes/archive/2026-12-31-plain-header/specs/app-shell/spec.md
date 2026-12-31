## ADDED Requirements

### Requirement: Plain page header

From 768 px a page's own level-one header SHALL have no rule under it, unless the page shows its title itself; a sticky header SHALL keep a solid band, so the content never reads under the title, with a soft fade under it. Its actions SHALL be drawn in the faint tone and in the normal tone while pointed at, focused or open, and SHALL always be shown. A sticky header SHALL stay in view at the page's full width, with its title in line with the list; once the content scrolls under it, it SHALL grow shorter: the day's briefing folds away and the title steps down one size, and both come back when the content returns to the top. It SHALL never narrow, move sideways or gain a box. Below 768 px the header SHALL be unchanged.

#### Scenario: The header at rest

- **WHEN** a person opens Today on a computer
- **THEN** the title one size larger than the row's, the lead line, the briefing and the actions show, with no line under them and the actions in a quieter tone

#### Scenario: The list scrolls under it

- **WHEN** the person scrolls the list down
- **THEN** the header stays in view at the same width and grows shorter, the briefing folding away and the title a size smaller, and the rows fade out under it without showing behind the title

#### Scenario: Back at the top

- **WHEN** the person scrolls back to the top
- **THEN** the header takes its height again, with the briefing and the larger title

#### Scenario: Pointing at an action

- **WHEN** the person points at or tabs to an action of the header
- **THEN** it shows in the normal tone

#### Scenario: The phone is unchanged

- **WHEN** a page is open below 768 px
- **THEN** the shell's bar and the day head look and behave as before
