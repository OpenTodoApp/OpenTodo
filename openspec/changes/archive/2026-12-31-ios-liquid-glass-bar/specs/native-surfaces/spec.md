## ADDED Requirements

### Requirement: The iOS bar in Apple's glass
With Native screens on, on iOS 26 and later the iOS app SHALL draw its tab bar, its add button and its tablet rail in Apple's Liquid Glass, with the add button's glass tinted in the accent and what scrolls under the bar fading into the page's background so no row's text reads through the glass, and SHALL keep everything else the bar does: the places, their order, the counts, the holds, minimising, the side strip and the accessible names. Before iOS 26 the bar SHALL look as it does on Android and the web. Presentation only: no data, works offline.

#### Scenario: iOS 26
- **WHEN** Native screens are on and the person opens Today on an iPhone with iOS 26
- **THEN** the bar and the add button are glass, the page shows through them, and the current place is marked

#### Scenario: Older iOS
- **WHEN** the person uses an iPhone with iOS 18
- **THEN** the bar is the opaque capsule it was before

#### Scenario: Holds stay
- **WHEN** the person holds the Today tab on the glass bar
- **THEN** the first task due today at a time still ahead opens, as before

#### Scenario: A long row under the bar
- **WHEN** a list scrolls a long task title under the glass bar, in light or dark, with Reduce Transparency on or off
- **THEN** the title fades out above the bar and cannot be read through the glass
