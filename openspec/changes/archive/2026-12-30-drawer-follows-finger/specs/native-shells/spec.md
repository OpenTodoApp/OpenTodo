## ADDED Requirements

### Requirement: The drawer follows the finger in the Android app
In the Android app on a phone, a drag to the right SHALL pull the closed menu drawer in and a drag to the left SHALL push the open one out, with the drawer's edge and its scrim moving as the finger moves. On release a flick SHALL decide by its direction, and otherwise the drawer SHALL settle on the side it is closer to. A drag that starts within 48 pixels of the left edge SHALL always be the drawer's. Elsewhere a drag SHALL be the drawer's only where nothing under the finger uses sideways moves: task rows, sideways scrollers that can still scroll that way, sliders and the field being edited SHALL keep theirs. A move that is more vertical than horizontal SHALL scroll. With the drawer closed, the system's left-edge gesture SHALL move it the same way; completed it SHALL leave the drawer open and cancelled it SHALL leave it closed. That needs Android 16: before it the system keeps the outermost edge for Back and tells the app only that Back happened, so there a swipe the system takes for Back SHALL stay an ordinary Back and SHALL NOT move the drawer, and a drag that starts just beside it is the drawer's. With the drawer open, "Back stays inside the Android app" says what that gesture does. When the gesture takes over a drag that already runs, the drawer SHALL go on from where it is. A drawer that is still settling SHALL be caught where it stands, in either direction. While a dialog or a native sheet is open no drag SHALL move the drawer; one that opens during a drag, a second finger or a change of the window's width SHALL end the drag where it began. With reduced motion the drawer SHALL NOT follow and SHALL open or close on release. The menu button, a tap beside the drawer and Back SHALL do the same without dragging. In a right-to-left language the drawer comes from the right and SHALL follow the touches that reach the page; the app's own left strip and lists SHALL keep their previous gestures. The app SHALL list `drawer-drag` and the page SHALL mark that it knows the drag; without either, both SHALL keep their previous gestures and strips. The app SHALL tell only a page of its own server about a finger, and a new document SHALL hear nothing of an old drag. The drag changes nothing stored and works offline.

#### Scenario: Pull it in
- **WHEN** a person drags right from the left of Today and stops half way without letting go
- **THEN** the drawer stands half way in, at the finger, and the scrim is half as dark

#### Scenario: Push it out
- **WHEN** the drawer is open and the person drags left on it or beside it, and lets go past the middle
- **THEN** the drawer goes out and the screen behind it is as it was

#### Scenario: Let go early
- **WHEN** a person pulls the drawer in by a third, holds still and lets go
- **THEN** the drawer goes back out and nothing opens

#### Scenario: A flick
- **WHEN** a person flicks right from the left edge over a short distance
- **THEN** the drawer opens

#### Scenario: A task row keeps its swipe
- **WHEN** a person swipes right on a task row, starting in the middle of the row
- **THEN** the row's own swipe action runs and the drawer stays closed

#### Scenario: A dialog is open
- **WHEN** a dialog is open and the person drags right from the left edge
- **THEN** the drawer stays closed

#### Scenario: Caught on its way
- **WHEN** the drawer is let go and still going out, and the person puts a finger down and drags right
- **THEN** the drawer goes on from where it was caught and does not jump

#### Scenario: A second finger
- **WHEN** a second finger comes down while the drawer is half way in
- **THEN** the drawer goes back out, and neither finger moves it until both are up

#### Scenario: The system's edge before Android 16
- **WHEN** a person on Android 14 with gesture navigation swipes right from the outermost left edge
- **THEN** that is Back as before and the drawer does not move, and the same swipe from 32 pixels beside the edge pulls the drawer in

#### Scenario: An older app
- **WHEN** an app from before this shows the new web app and a person swipes a task row from 35 pixels beside the edge
- **THEN** the row's own swipe runs, as before

#### Scenario: An older server
- **WHEN** the app shows the web app of a server that does not know the drag, and the person swipes from the left edge
- **THEN** the app goes back or opens the menu as it did before

## MODIFIED Requirements

### Requirement: Back stays inside the Android app
On Android, Back SHALL first close what the web app has open (a dialog, a sheet, a task), then go back in the app's history. On any in-app phone screen with no blocking overlay and the drawer closed, the app SHALL handle a completed left-edge system gesture before traversing history. It SHALL open the drawer on the current screen without going back. When the drawer is already open, a completed left-edge system gesture SHALL close only the drawer, keep the current screen and consume the gesture. After giving blocking overlays priority, a right-edge swipe or Back button press SHALL close an open phone drawer before consulting navigation history. The current screen SHALL stay in the foreground. With the drawer closed, a later Back SHALL traverse history or leave the app from its first screen. Where the sidebar is a column (a tablet), Back on the first screen SHALL leave the app. A cancelled gesture SHALL do nothing and SHALL NOT affect the next Back. These rules SHALL hold after returning to the app from the launcher. The shell SHALL ask the page through the `root-back` capability with the cancellable left-swipe or drawer-dismissal event; a page that declines or takes longer than 500 ms SHALL fall back to ordinary Back navigation. Before it leaves from its first screen, the shell SHALL tell the page with the original Back event marked as leaving: the page SHALL go to the start view and not hold the shell, and a page from before the mark SHALL do what it always did with that event, so the updated APK with an older web app keeps its behavior. A previous APK and the updated web app SHALL keep the behavior of the original Back event. The scripts and answers SHALL be part of the shared bridge fixtures. There are no data writes.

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
- **WHEN** the page does not answer within 500 ms, or the OS does not report a swipe edge and the drawer is closed
- **THEN** Back on the first screen goes to the background

#### Scenario: The updated app with an older server
- **WHEN** the web app knows only the original Back event, and the person presses Back or swipes from the left edge on the first screen
- **THEN** the menu opens and the app stays, and the next Back leaves, as before

#### Scenario: A server whose page closes the menu but does not know the app is leaving
- **WHEN** Back on the app's first screen opened the menu of such a page and Back is pressed again, with no touch in between
- **THEN** the menu closes and the app leaves; the two do not take turns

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
