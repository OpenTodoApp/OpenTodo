## ADDED Requirements

### Requirement: Circles in the user's order
The Circles view SHALL list circles in the user's own order. Each circle's menu SHALL offer Move up and Move down (not at the first or last place), each one step of undo history, written as the circle's `position` offline and converging by last-writer-wins. Under each face the person's name and how long it has been SHALL be centred. The People page SHALL open on the view (Everyone, Circles, Orbit or Places) last chosen on that device, with no setting.

#### Scenario: Family first
- **WHEN** the circles read Work, Friends, Family and the user chooses Move up on Family twice
- **THEN** they read Family, Work, Friends on every device of the user, and Undo moves Family back one place

#### Scenario: Back on Circles
- **WHEN** the user chose Circles, closed the app and opens People again on the same device
- **THEN** People shows Circles
