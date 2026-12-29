## MODIFIED Requirements

### Requirement: Back stays inside the Android app
On Android, Back SHALL first close what the web app has open (a dialog, a sheet, a task), then go back in the app's history. On any in-app phone screen with no blocking overlay and the drawer closed, the app SHALL handle a completed left-edge system gesture before traversing history. It SHALL open the drawer on the current screen without going back. When the drawer is already open, a completed left-edge system gesture SHALL close only the drawer, keep the current screen and consume the gesture. After giving blocking overlays priority, a right-edge swipe or Back button press SHALL close an open phone drawer before consulting navigation history. The current screen SHALL stay in the foreground. With the drawer closed, a later Back SHALL traverse history or leave the app from its first screen. Where the sidebar is a column (a tablet), Back on the first screen SHALL leave the app. A cancelled gesture SHALL do nothing and SHALL NOT affect the next Back. These rules SHALL hold after returning to the app from the launcher. The shell SHALL ask the page through the `root-back` capability with the cancellable left-swipe or drawer-dismissal event; a page that declines or takes longer than 500 ms SHALL fall back to ordinary Back navigation. A previous APK and the updated web app SHALL keep the behavior of the original Back event. The scripts and answers SHALL be part of the shared bridge fixtures. There are no data writes.

#### Scenario: Back after returning
- **WHEN** the user leaves the first screen with Back, reopens from the launcher, opens a task and presses Back
- **THEN** the task closes and the app stays on the first screen

#### Scenario: Back on the first screen
- **WHEN** the user completes a left-edge system Back gesture on the first screen with its phone drawer closed
- **THEN** the sidebar opens and the app stays

#### Scenario: Back with that sidebar open
- **WHEN** the user presses Back or swipes from the right with the left-swipe drawer open
- **THEN** the sidebar closes and the app stays on the same screen. The next Back follows the regular history or goes to the background if there is no previous screen

#### Scenario: A sidebar opened with the menu button
- **WHEN** the user opens the sidebar with the menu button on the first screen and presses Back
- **THEN** the sidebar closes and the app stays on that screen

#### Scenario: An older web app or shell
- **WHEN** the page does not answer the left-swipe event within 500 ms, or the OS does not report a swipe edge and the drawer is closed
- **THEN** Back on the first screen goes to the background

#### Scenario: Ordinary Back on the first screen
- **WHEN** the user presses the system Back button or completes a right-edge system Back gesture on the first screen with no overlay
- **THEN** the app goes to the background and the sidebar stays closed

#### Scenario: Left swipe after navigating
- **WHEN** the user navigates from Inbox to another phone screen and completes a left-edge system gesture with the sidebar closed
- **THEN** the sidebar opens on the current screen and closing it with Back leaves that screen in place

#### Scenario: Left swipe with the drawer open
- **WHEN** the user completes a second left-edge system gesture after opening the sidebar on any phone screen
- **THEN** the sidebar closes, the current screen stays visible and the app stays in the foreground
- **AND** a later right-edge swipe or Back button press follows the existing Back behavior
