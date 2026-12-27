## ADDED Requirements

### Requirement: Copy safe sync diagnostics

The sync status popover SHALL offer Copy and Retry. Copy SHALL include only bounded operational fields, exclude server response bodies and report success only after copying succeeds. Retry SHALL request an immediate sync.

#### Scenario: Inspect and retry a failed sync

- **WHEN** a person taps the sync error in the expanded sidebar
- **THEN** the popover shows the full error sentence with Copy and Retry
- **AND** choosing Retry starts a sync and the popover closes when it succeeds

#### Scenario: Rejected copy

- **WHEN** the platform cannot write to the clipboard
- **THEN** the status does not indicate that the report was copied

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
- **THEN** the popover closes, the alert and the control disappear and the brand line returns
