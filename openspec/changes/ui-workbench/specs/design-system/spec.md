# Spec Delta

## ADDED Requirements

### Requirement: Preview with realistic data
The repository SHALL offer one command that builds the app, starts it on a fresh data directory filled with the same account the screen checks use, prints the address and the sign-in, and keeps running until stopped, and one command that photographs any screen or overlay named in the layout check's screen list, or any path, at the requested widths and themes. Both SHALL need nothing but the Go and Node toolchains and Playwright with Chromium, and SHALL contact no outside host.

#### Scenario: Seeing the app
- **WHEN** a contributor runs `make preview`
- **THEN** the app answers on `http://127.0.0.1:8090` and signing in as the printed account shows projects, tasks in every state, comments and views

#### Scenario: Photographing a screen with its overlay
- **WHEN** a contributor runs `make shots SCREENS=inbox:task-detail` while the preview runs
- **THEN** four images of the Inbox with the task panel open are written, at 1280 and 390 px in light and dark

#### Scenario: Unknown screen
- **WHEN** a contributor asks for a screen name the layout check does not have
- **THEN** the command fails naming the screen and how to list the names

#### Scenario: No preview running
- **WHEN** a contributor runs `make shots` without a preview
- **THEN** the command fails saying to start `make preview` first

### Requirement: Phone screens under the token lint
The token lint and the design ESLint rules SHALL cover the phone screens (`web/src/phone`) as they cover the desktop screens, with a per-file allow-list that may only shrink.

#### Scenario: Raw size on a phone screen
- **WHEN** a change adds `rounded-md` to a phone component that is not on the allow-list
- **THEN** the token lint fails naming the file and line
