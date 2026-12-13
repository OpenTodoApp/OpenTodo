## ADDED Requirements

### Requirement: Back and Forward in the installed app
In the installed app's own window (display mode standalone) from 768 px wide, outside a native app frame, the expanded sidebar's header row SHALL show Back and Forward between the workspace control and Search, each an icon button named "Back" and "Forward" in its tooltip and accessible name, the arrows mirrored right to left. They SHALL step back and forward through the window's history exactly as the browser's own Back and Forward do, so a page that asks before it is left asks, and an open overlay closes on Back. Where the browser reports that the window's history has no earlier or no later entry, Back or Forward SHALL be shown off; where it cannot tell, both SHALL stay on. A browser tab, the phone layout below 768 px, the icon rail and a native app frame SHALL not show them. The header row SHALL keep its height and every other control's place. This is presentation only and works offline.

#### Scenario: Back to the last page
- **WHEN** the installed app on a 1280×800 screen opened Today, then the user opened a project
- **THEN** pressing Back in the sidebar's header row shows Today, and Forward then shows the project again

#### Scenario: The first page of the window
- **WHEN** the installed app has just opened on Today
- **THEN** Back and Forward are shown off

#### Scenario: In a browser tab
- **WHEN** the web app is open in a browser tab on a 1280×800 screen
- **THEN** the sidebar's header row holds the workspace control, Search and Add task only

#### Scenario: On a phone
- **WHEN** the installed app runs on a 390 px screen
- **THEN** no Back and Forward buttons are in the menu drawer, and the bar's Back and the edge swipe work as before
