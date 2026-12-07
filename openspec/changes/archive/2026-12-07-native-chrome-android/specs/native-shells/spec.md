## ADDED Requirements

### Requirement: Hosted pages and navigation messages
A shell that draws a native frame SHALL list the capability `frame` and SHALL tell the web app over bridge version 2 that it draws the tab bar and Back, with the space its bar takes at the bottom. The web app, hosted this way, SHALL report every route change with the page's title, its depth (0 for a destination of the tab bar or the menu, more for deeper pages), how it was reached (a new page, a step back or a replacement), whether it can go back and whether the page has drawn, and what the tab bar shows: the bar at all, minimised by the page's scroll, and the add button. The shell SHALL be able to ask the web app to open a route, go back, act on a tap or hold of a tab, open the menu drawer and open quick add. Only the shell decides where Back goes. The web app SHALL NOT change its history on its own while hosted, except by following a link the person tapped, which it reports. Titles follow the encrypted-account rule. These messages carry no task data and add no synced data.

#### Scenario: A link inside a page
- **WHEN** the person taps a project's name inside a hosted task page
- **THEN** the web app opens the project and reports it as a new page, and the shell pushes a screen for it

#### Scenario: Back from the shell
- **WHEN** the shell asks the web app to go back from a task opened from Upcoming
- **THEN** the web app shows Upcoming and reports it as a step back with depth 0

#### Scenario: Locked account
- **WHEN** an encrypted account, locked or not, has a task page open
- **THEN** the report carries no title, so the task's title never reaches the shell

### Requirement: The shell keeps the last screen for a quick start
A shell with the native frame SHALL keep an image of the last root screen and the last tab counts on the device, and SHALL draw them on a cold start until the web app reports that its page has drawn. For an encrypted account, the shell SHALL NOT keep or show such an image while the account is locked, and SHALL delete it on sign-out, server change and lock. The image never leaves the device and is never synced.

#### Scenario: Cold start
- **WHEN** the person opens the app after it was closed, with Native screens on
- **THEN** the tab bar and the last Today appear at once, and the live page replaces them without a jump once it has drawn

#### Scenario: Locked account
- **WHEN** the app starts with the encrypted account locked
- **THEN** no image of the last screen is shown, and the unlock screen appears
