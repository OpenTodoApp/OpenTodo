## ADDED Requirements

### Requirement: Overflow menu follows its button

The widget overflow menu SHALL appear in its final position beside the button that was tapped, without an entrance animation or dimming the launcher. It SHALL stay within the available screen space.

#### Scenario: Open and dismiss the menu
- **WHEN** a user taps a list widget’s overflow button
- **THEN** the menu appears directly below the button with their right edges aligned where space permits, without sliding or fading in, and tapping outside dismisses it

#### Scenario: Button near the bottom edge
- **WHEN** there is too little space below the button
- **THEN** the menu opens above the button within the visible window

#### Scenario: Widget host omits the button bounds
- **WHEN** the widget host starts the menu without supplying the button bounds
- **THEN** the menu remains available at the upper-right edge of the usable window
