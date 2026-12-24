## ADDED Requirements

### Requirement: The bar on the side on iPhone Duo
With Native screens on, the iOS app SHALL draw its tab bar (as an upright strip, Add at its foot) and its tablet rail on the edge iOS keeps for an app's bars when iOS names one, with a task's panel beside the rail. On an iPhone's inner display held upright the rail SHALL lie along the bottom. Elsewhere the bar stays at the bottom and the rail on the left. Presentation only: no data, works offline, and folding or rotating keeps the route and scroll.

#### Scenario: Closed
- **WHEN** Native screens are on and the person opens OpenTodo on an iPhone Duo's outer display
- **THEN** the four tabs and Add stand in a strip on the right edge and the list fills the rest

#### Scenario: Open and held sideways
- **WHEN** the person unfolds the iPhone Duo and holds it sideways
- **THEN** the rail is on the right edge, and a task opened from Today floats beside it

#### Scenario: Open and held upright
- **WHEN** the person holds the unfolded iPhone Duo upright
- **THEN** the rail lies along the bottom of the display

#### Scenario: Other devices
- **WHEN** the person uses an iPad or another iPhone
- **THEN** the bar and the rail are where they were
