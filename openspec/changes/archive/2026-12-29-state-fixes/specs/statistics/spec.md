## ADDED Requirements

### Requirement: The weekday and hour grid fits a half-width card
With a fine pointer the weekday and hour grid's columns SHALL be 16 px, its largest dot no larger, so the 24 hours fit a half-width card at 1280 px without scrolling and no dot is cut or faded at the card's edge; on touch the columns stay 24 px and the grid scrolls sideways inside its card as before.

#### Scenario: Late completions on a Thursday
- **WHEN** Statistics shows this week at 1280 px and a task was completed on Thursday at 22:00
- **THEN** Thursday's 22:00 dot is whole inside the card, in the light and the dark theme
