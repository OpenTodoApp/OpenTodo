## MODIFIED Requirements

### Requirement: The back swipe follows the finger
In the Android app on a phone the edge is the drawer's (`native-shells` "The drawer follows the finger in the Android app"), and this swipe SHALL NOT run. On any other touch device, a swipe from the start edge on a page with Back SHALL move the page with the finger and SHALL go back when released past a third of the width or with a flick, continuing from where the finger left it; otherwise the page SHALL return to its place. On a page without Back the swipe SHALL pull the menu open with the finger. With reduced motion the swipe SHALL act on release without following. From its first clearly sideways move to the right, the swipe SHALL hold the touch, so the browser neither scrolls nor pans the page under it nor cancels the touch, whatever is under the finger; a drift of a point or two and a move that goes up or down more than sideways before the swipe takes the touch SHALL be left to the scroll, and a move a lifted drag already holds SHALL be left to the drag. The swipe SHALL keep following when the page re-renders the element the touch started on. Once taken, a diagonal SHALL move the page sideways only, with the page's scroll position unchanged. A second finger, even one that only taps, or a touch the system cancels SHALL return the page to its place and do nothing. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: A short slow swipe
- **WHEN** a person drags a task page a fifth of the way across and lets go slowly
- **THEN** the page returns and the route stays

#### Scenario: A flick on a tablet
- **WHEN** a person flicks a task page from the edge on a 1024 px wide tablet
- **THEN** it goes back even though the finger moved less than a third of the width

#### Scenario: Back from a task page on an iPhone
- **WHEN** a person on an iPhone opens a task from Today and swipes right from the left edge of its page, over the notes, past a third of the width
- **THEN** the page follows the finger all the way and Today is shown again, as when they tap the back arrow

#### Scenario: A diagonal swipe
- **WHEN** a person swipes from the left edge of a task page sideways first and then down and to the right, and lets go past a third of the width
- **THEN** the page moves sideways only, does not scroll, and goes back

#### Scenario: A steep move from the edge
- **WHEN** a person's finger lands in the edge strip of a task page, drifts a point to the right, then moves up or down
- **THEN** the page scrolls and stays, and nothing follows the finger

#### Scenario: The system takes the touch
- **WHEN** a swipe back is under way and the system cancels the touch
- **THEN** the page returns to its place and the route stays
