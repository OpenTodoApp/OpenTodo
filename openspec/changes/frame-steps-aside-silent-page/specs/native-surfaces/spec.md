## ADDED Requirements

### Requirement: The iPhone frame steps aside for a silent page

On iPhone, when a page of the server has finished loading and has not spoken on the native channel within 10 seconds, the frame SHALL step aside as with Native screens off, so that the web app's own bar, Back and screens serve alone. The frame SHALL host again as soon as the page speaks on the channel, and a newly loaded page SHALL be hosted until its own wait ends.

#### Scenario: A page that never speaks

- **WHEN** Native screens is on and a page of the server loads but sends nothing on the channel for 10 seconds
- **THEN** the frame stops drawing its bar and its edge swipe, and the web app's own bar and Back are the only ones

#### Scenario: The page speaks later

- **WHEN** the frame has stepped aside and the page then sends `ready` or `navigated`
- **THEN** the frame hosts the page again

#### Scenario: A page that speaks in time

- **WHEN** the page speaks on the channel before the wait ends
- **THEN** the frame keeps hosting it
