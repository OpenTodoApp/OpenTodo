## ADDED Requirements

### Requirement: Android opens a detail in the running app
When the configured server's unlocked page is ready, Android SHALL open an ordinary habit or task from a widget or reminder in that page without reloading it. A task link naming a list SHALL retain that list as its Back destination. A cold launch or a page without navigation support SHALL still open the original link. Commands and sign-in SHALL keep their existing handling. Opening a link works with the same local copy offline and creates no operation or change to convergence.

#### Scenario: Another habit
- **WHEN** a person opens a habit widget link with a ready app in the background
- **THEN** the requested habit opens without restarting the web app

#### Scenario: Back from a task
- **WHEN** the person opens a Today widget task from a different page and goes Back
- **THEN** Today appears

#### Scenario: A page cannot handle the tap
- **WHEN** the app has no ready page for the configured server or the page does not support navigation
- **THEN** the original launch URL opens through the normal loading path

#### Scenario: A later tap wins
- **WHEN** a second link arrives before a response to the first
- **THEN** a late answer from the first cannot replace the second destination

#### Scenario: Protected and command links
- **WHEN** a link carries an action or the app is locked or signed out
- **THEN** the link gets no shortcut around authorization, unlocking or sign-in
