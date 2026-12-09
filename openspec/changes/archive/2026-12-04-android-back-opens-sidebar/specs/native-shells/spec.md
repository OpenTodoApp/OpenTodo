## MODIFIED Requirements

### Requirement: Back stays inside the Android app
On Android, Back SHALL first close what the web app has open (a dialog, a sheet, a task), then go back in the app's history. On the app's first screen, with nothing open, Back SHALL open the phone sidebar (the drawer) when the sidebar is a drawer, and Back with that drawer still open SHALL close it and leave the app; a drawer the user opened another way (the menu button, a swipe) SHALL close with Back as any open overlay. Where the sidebar is a column (a tablet), Back on the first screen SHALL leave the app. The app SHALL leave only from its first screen. This SHALL hold every time the app is shown, including after Back has left the app and the user returned to it without the app having been closed. The shell SHALL ask the page through the bridge capability `root-back`: it dispatches a cancelable event and stays only when the page cancelled it; a page that does not answer, answers otherwise or takes longer than 500 ms SHALL leave the app as before, so Back can never be stuck, and a shell or page without the capability SHALL keep leaving the app from the first screen. The script and answers SHALL be part of the shared bridge fixtures. It changes no data, so offline behaviour and convergence are unaffected.

#### Scenario: Back after returning
- **WHEN** the user leaves the app with Back from Today, opens it again from the launcher, opens a task and presses Back
- **THEN** the task closes and the app stays open on Today

#### Scenario: Back on the first screen
- **WHEN** the user presses Back on the screen the app started on, on a phone, with nothing open
- **THEN** the sidebar opens and the app stays

#### Scenario: Back with that sidebar open
- **WHEN** the user presses Back again while the sidebar Back opened is still open
- **THEN** the sidebar closes and the app goes to the background, as any Android app does

#### Scenario: A sidebar opened with the menu button
- **WHEN** the user opens the sidebar with the menu button on the first screen and presses Back
- **THEN** the sidebar closes and the app stays on that screen

#### Scenario: An older web app or shell
- **WHEN** the shell does not list `root-back`, or the page does not answer within 500 ms
- **THEN** Back on the first screen sends the app to the background, as before
