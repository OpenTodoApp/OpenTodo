# Spec Delta

## ADDED Requirements

### Requirement: A failed reload keeps the iPhone app's page
While a page of the server shows in the iOS shell, a reload or navigation of it that fails because the server cannot be reached, or that a newer one cancels, SHALL leave that page showing with its local data, and SHALL NOT replace it with the shell's offline screen; the web app reports that it is offline itself. Once a page of the server has loaded before, a pull to refresh or a page the shell opens (a widget, a reminder, a quick action) that has had no answer from the server within a few seconds SHALL stop, and the page that showed SHALL stay. The offline screen SHALL show only when no page of the server shows. Navigations the page starts itself, downloads and exports SHALL get no such deadline. This reads and writes no task data, stores nothing, and changes nothing that syncs; the web app syncs when the server answers again.

#### Scenario: Pull to refresh against a server that is off
- **WHEN** the iPhone app shows Today, its server switched off behind a VPN where the address never answers, and the user pulls to refresh
- **THEN** within a few seconds the refresh control ends and Today stays, with its locally stored tasks

#### Scenario: A reminder opens a task while the server is off
- **WHEN** the iPhone app shows Today, its server does not answer, and the user opens a task from a reminder
- **THEN** within a few seconds the load stops and the app stays on the page that showed, never on the offline screen

#### Scenario: A server that refuses the connection
- **WHEN** a page the shell reloads fails at once because the server refuses the connection
- **THEN** the page that showed stays

#### Scenario: Nothing shows yet
- **WHEN** the app's first load of a launch fails and the web view's copy is missing
- **THEN** the offline screen shows with Try again, as before
