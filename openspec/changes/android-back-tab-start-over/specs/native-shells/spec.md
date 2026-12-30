## ADDED Requirements

### Requirement: A place of the Android bar starts Back over
On Android with native screens on, choosing a place in the bottom bar with a plain tap SHALL start the app's history over from that place: Back SHALL never return to a screen shown before that tap, so from that place Back follows "Back stays inside the Android app" as on the first screen. A hold on a tab, and Search, SHALL not start it over. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: Tasks opened between taps on Today
- **WHEN** the user opens a task, taps Today in the bottom bar, opens a second task, taps Today again, opens a third task and presses Back three times
- **THEN** the first Back shows Today, the second opens the sidebar, and the third leaves the app

#### Scenario: A hold on Today
- **WHEN** the user holds the Today tab, which opens the next timed task, and presses Back
- **THEN** Back goes back as before the hold, through the screens shown before it

### Requirement: The Android app comes back on the start view after Back
When Back leaves the Android app from its first screen, the page SHALL go to the start view in place of the screen it was on, so the app shows the start view when it is shown again. With the start view "Last used" it SHALL stay where it was. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: Leaving from Today
- **WHEN** the user, whose start view is the Inbox, leaves the app with Back from Today and opens it again from the launcher
- **THEN** the app shows the Inbox

#### Scenario: Last used
- **WHEN** the start view is "Last used" and the user leaves the app with Back from Today
- **THEN** the app shows Today when it is opened again
