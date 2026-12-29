## ADDED Requirements

### Requirement: Open in maps on an iPhone or iPad
On an iPhone or iPad, in the iOS app or a browser, **Open in maps** SHALL open an `https://maps.apple.com/` address for the place, which opens the Maps app, instead of a `geo:` link, which neither handles. Other phones keep the `geo:` link and computers OpenStreetMap.

#### Scenario: Tap Open in maps in the iOS app
- **WHEN** the person taps Open in maps on a task with a place in the iOS app
- **THEN** the Maps app opens on that place
