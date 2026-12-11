# Spec Delta

## MODIFIED Requirements

### Requirement: Unlinked mentions can be turned off
Settings › General › Features SHALL offer an **Unlinked mentions** switch, on by default, stored as the synced preference `user_prefs.unlinked_mentions` ("off" hides; empty or any other value shows and is kept), written offline first and converging by last-writer-wins. While it is off, the folded Unlinked mentions line SHALL not show under any note, task or project; Linked references SHALL show as before.

#### Scenario: Turned off
- **WHEN** the user turns Unlinked mentions off
- **THEN** no Unlinked mentions line shows on any of their devices after sync, and Linked references still do

#### Scenario: Turned back on
- **WHEN** the user turns it on again
- **THEN** the line shows again with its count
