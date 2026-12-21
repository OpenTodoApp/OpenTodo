# Spec Delta

## ADDED Requirements

### Requirement: The setup token can come from a file

The server SHALL accept the setup token from the file named by `OPENTODO_SETUP_TOKEN_FILE`, read when the first account is
created, and SHALL refuse to start when both `OPENTODO_SETUP_TOKEN` and `OPENTODO_SETUP_TOKEN_FILE` are set. This touches no
synced data, so it has no offline or convergence behaviour.

#### Scenario: Written after start
- **WHEN** OpenTodo starts with `OPENTODO_SETUP_TOKEN_FILE` pointing to a file that does not exist yet, and a companion writes a
  token there a minute later
- **THEN** the first account can be created only with that token

#### Scenario: Wrong token
- **WHEN** a first registration carries a token that is not the file's
- **THEN** the server answers with `setup_token_invalid` and creates nothing

#### Scenario: No file
- **WHEN** the file is missing or empty
- **THEN** the first account is guarded as when no token is configured

#### Scenario: Both set
- **WHEN** both settings are set
- **THEN** the server does not start and says to set only one
