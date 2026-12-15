## ADDED Requirements

### Requirement: The formatting row stays in view
While the formatting row is shown (on a coarse pointer while the editor has focus, or through the Formatting toggle), it SHALL stay in view while a long note scrolls: at the top of the panel's or page's own scroller, just under the page's sticky header, on the scroller's background, with the note's corner buttons beside it, until the note's end scrolls past. It SHALL not become a chrome row of the page nor add a scroll region. A line of the note that wraps SHALL start at the text's edge, in a list item too. Nothing is stored, so offline behaviour and convergence are unchanged.

#### Scenario: Formatting halfway down a long note
- **WHEN** the user on a phone writes in a note longer than the screen and scrolls to its middle
- **THEN** the formatting row is under the page's header, and tapping Bold applies bold to the selection

#### Scenario: Past the note's end
- **WHEN** the user scrolls on to the note's Project and Labels
- **THEN** the row has left with the note's end and no longer covers anything

#### Scenario: A wrapped bullet
- **WHEN** a bullet's text wraps onto a second line
- **THEN** the second line starts exactly under the first line's first letter
