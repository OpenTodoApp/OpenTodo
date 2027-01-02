## ADDED Requirements

### Requirement: A task's page offers the Android app
On an Android browser's `/task/<id>` page, the web app SHALL offer a translated, dismissible action to open that task in the official Android app. It SHALL also be available before sign-in and on a page served by the service worker. It SHALL be absent inside native shells and on other pages. Only a tap SHALL request the handoff. The browser SHALL keep ordinary HTTPS navigation and provide a safe fallback when the app is absent.

The Android shell SHALL accept `opentodo://open?url=<encoded task address>` only for an unambiguous single task on the configured server, matching scheme, host and effective port. It SHALL refuse malformed addresses, credentials, paths with extra or escaped separators, public links and other origins. It SHALL open the task through the usual foreground flow, subject to sign-in, unlock and access checks. It SHALL never change servers, navigate to an external site or run an arbitrary command. Only the presence of the query word `complete` SHALL be handed on, with no value. Completion SHALL require the existing visible confirmation.

#### Scenario: An Android calendar link
- **WHEN** a person opens a calendar link to `https://tasks.example.org:8443/task/abc` in an Android browser while signed out of the web app
- **THEN** the browser shows the sign-in screen and offers to open OpenTodo
- **AND** tapping the action opens task `abc` in the app configured for `https://tasks.example.org:8443`, from a cold start or in an existing session

#### Scenario: Keep using the browser
- **WHEN** the person dismisses the action or the app is absent
- **THEN** the task page remains available in the browser and no task data changes
- **AND** the banner leaves the task's controls accessible and dismissing it preserves work in progress

#### Scenario: An update is ready
- **WHEN** the browser offers a web app update on a phone while the task action is visible
- **THEN** the two notices stay readable and each action can be tapped

#### Scenario: A different server or path
- **WHEN** the app receives a link for another server or port, a public link, a malformed id, a trailing slash or a command
- **THEN** the link opens no task, runs no command and leaves the configured server unchanged

#### Scenario: A completion link
- **WHEN** a person follows `/task/abc?complete=1&x=y` and chooses Open in OpenTodo
- **THEN** the app opens `/task/abc?complete` and asks before completing the task
- **AND** cancelling leaves the task unchanged

#### Scenario: Another task arrives while a question is open
- **WHEN** a person follows a second task link while the first task's confirmation is open or waiting for sync
- **THEN** the new task opens without the first task's question and neither task is completed

#### Scenario: The phone requires an unlock
- **WHEN** the person opens a task with the Android app lock active and cancels the system prompt
- **THEN** the task and its question wait until the person unlocks OpenTodo

#### Scenario: Local data and access
- **WHEN** the browser serves a cached task page offline and the person chooses the app
- **THEN** the same handoff is available, a locked app still requires unlock and the app can show a task it has locally
- **AND** an unavailable or deleted task follows the usual task page behavior
