## MODIFIED Requirements

### Requirement: Sync error visible in compact layouts

When sync fails with an error, the status control SHALL keep its label ("Sync error") beside the alert icon in the expanded sidebar, and on the icon rail SHALL show the alert icon in the danger tone with the label and the detail in its tooltip and accessible name. The failure SHALL be announced once as an alert, and activating the control SHALL open a popover with the full error sentence, Copy and Retry in both layouts. The popover SHALL close when sync recovers. When sync is healthy, no control SHALL be shown in either layout.

#### Scenario: Error in the icon rail

- **WHEN** sync fails while the sidebar is in compact mode
- **THEN** the alert icon shows in the danger tone, "Sync error" is announced once, and a tap opens the full error sentence with Copy and Retry

#### Scenario: Healthy compact mode stays quiet

- **WHEN** sync is idle with nothing pending in compact mode
- **THEN** no sync control and no alert is shown

#### Scenario: Error clears

- **WHEN** a later sync succeeds
- **THEN** the popover closes, the alert and the control disappear
