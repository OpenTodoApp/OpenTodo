# Spec Delta

## ADDED Requirements

### Requirement: A code to connect an app

Settings SHALL show this server's address as text and as a QR code, for an app or a companion to connect to. It carries no
secret, and it is shown only to a signed-in member. It touches no synced data, so it has no offline or convergence behaviour.

#### Scenario: Scanned
- **WHEN** Ari opens Settings → Sessions → Connect an app and scans the code with OpenTodo Family
- **THEN** OpenTodo Family has the server's address and asks Ari to sign in

#### Scenario: Signed out
- **WHEN** someone who is not signed in opens the settings address
- **THEN** they see the sign-in screen and no address code
