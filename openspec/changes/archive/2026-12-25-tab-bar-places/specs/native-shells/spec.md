## MODIFIED Requirements

### Requirement: Hosted pages and navigation messages
A shell that draws a native frame SHALL list the capability `frame` and SHALL tell the web app over bridge version 2 that it draws the tab bar and Back, with the space its bar takes at the bottom. The web app, hosted this way, SHALL report every route change with the page's title, its depth (0 for a destination of the tab bar or the menu, more for deeper pages), how it was reached (a new page, a step back or a replacement), whether it can go back and whether the page has drawn, and what the tab bar shows: the bar at all, minimised by the page's scroll, the add button, and, to a shell that knows them, the bar's places (each an id, an icon from a fixed set and a name) and the place whose screen is open. The shell SHALL be able to ask the web app to open a route, go back, act on a tap or hold of a tab or of any place the bar holds, open the menu drawer and open quick add. Only the shell decides where Back goes. The web app SHALL NOT change its history on its own while hosted, except by following a link the person tapped, which it reports. Titles follow the encrypted-account rule. These messages carry no task data and add no synced data.

#### Scenario: A link inside a page
- **WHEN** the person taps a project's name inside a hosted task page
- **THEN** the web app opens the project and reports it as a new page, and the shell pushes a screen for it

#### Scenario: Back from the shell
- **WHEN** the shell asks the web app to go back from a task opened from Upcoming
- **THEN** the web app shows Upcoming and reports it as a step back with depth 0

#### Scenario: Locked account
- **WHEN** an encrypted account, locked or not, has a task page open
- **THEN** the report carries no title, so the task's title never reaches the shell

#### Scenario: An older shell
- **WHEN** the person chose Calendar as a place and opens an app whose shell predates the bar's places
- **THEN** the shell gets no places and keeps drawing Inbox, Today, Upcoming and Projects, which work as before
