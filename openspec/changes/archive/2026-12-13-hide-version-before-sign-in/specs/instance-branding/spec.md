## MODIFIED Requirements

### Requirement: Powered by OpenTodo
On a branded instance the sign-in card's footer SHALL read "Powered by OpenTodo · AGPL-3.0 · no tracking, no telemetry"; an unbranded instance keeps "OpenTodo · AGPL-3.0 · no tracking, no telemetry". The footer SHALL NOT name the server's version, which the server tells only once signed in. Settings → About SHALL be unchanged.

#### Scenario: Footer
- **WHEN** a visitor opens the sign-in screen of an instance with a logo
- **THEN** the footer starts with "Powered by OpenTodo"

#### Scenario: No version before sign-in
- **WHEN** a visitor opens the sign-in screen of a server running 1.4.0
- **THEN** the footer reads "OpenTodo · AGPL-3.0 · no tracking, no telemetry" and "1.4.0" appears nowhere on the screen
