# Spec Delta

## MODIFIED Requirements

### Requirement: Objectives switch
Each user SHALL have the preference `objectives`, an additive user_prefs field. Empty or any unknown value means off, `on` means on, and a client SHALL keep an unknown value unchanged. It SHALL be written as an operation, synced to that user's devices only, editable offline, and converging by last-writer-wins. Settings → General → Features SHALL show it as a switch, off by default whichever How you work choice is made. While it is off, the Plan SHALL show no strip and the weekly review no Objectives section. Objectives SHALL be kept and stay available through the export, REST, the CLI and MCP.

#### Scenario: Simple lists see nothing new
- **WHEN** a user who never turned the switch on opens the Plan and the weekly review
- **THEN** neither shows anything about objectives

#### Scenario: Turned off keeps the data
- **WHEN** a user with objectives turns the switch off and later on again
- **THEN** the same objectives are shown, and no operation was written on them
