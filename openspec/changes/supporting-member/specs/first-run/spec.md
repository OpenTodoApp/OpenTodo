# first-run Specification

## ADDED Requirements

### Requirement: Supporter badge on It's all set
The setup's last step, It's all set, SHALL show after its support links a Supporter badge switch, off by default, that says what it allows and which address (OpenSpec `supporting-member`, "Nothing by itself"). Open OpenTodo SHALL close the setup whether it is on or off. It SHALL be hidden on a demo, in a native shell and where the server cannot check a badge.

#### Scenario: Going on without it
- **WHEN** a person presses Open OpenTodo without touching the switch
- **THEN** the setup closes, the choice stays off, and nobody is contacted
